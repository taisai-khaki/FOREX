import { describe, expect, it } from 'vitest';
import type { CatalogSignal } from './ruleEngine';
import type { CatalogEvaluator } from './ruleEngine';
import {
  DEFAULT_PAPER_SETTINGS,
  closeManually,
  closePaperPosition,
  emptyPaperState,
  evaluatePaperExit,
  getPaperMetrics,
  getPaperSessionGate,
  markPaperPosition,
  openPaperPosition,
  validatePaperSettings,
} from './paperTrading';

function signal(overrides: Partial<CatalogSignal> = {}): CatalogSignal {
  return {
    ruleId: 19,
    direction: 'BUY',
    timeframe: '1h',
    timestamp: 1000,
    entryIndex: 0,
    triggerIndex: 0,
    entry: 1.1,
    stopLoss: 1.099,
    takeProfit: 1.102,
    maxBars: 12,
    exitKind: 'trend',
    centerPrice: null,
    oppositeSignal: false,
    reasons: ['test'],
    approximation: false,
    ...overrides,
  };
}

const evaluator = { customExit: () => null } as unknown as CatalogEvaluator;

describe('New York paper-session gate', () => {
  it('blocks the daily cutoff and reopens at 17:00 New York', () => {
    expect(getPaperSessionGate(Date.parse('2026-12-24T21:54:00Z')).open).toBe(true);
    expect(getPaperSessionGate(Date.parse('2026-12-24T21:55:00Z')).open).toBe(false);
    expect(getPaperSessionGate(Date.parse('2026-12-24T21:59:00Z')).open).toBe(false);
    expect(getPaperSessionGate(Date.parse('2026-12-24T22:00:00Z')).open).toBe(true);
  });

  it('stays flat over the weekend and reopens Sunday at 17:00 New York', () => {
    expect(getPaperSessionGate(Date.parse('2026-12-25T21:55:00Z')).open).toBe(false);
    expect(getPaperSessionGate(Date.parse('2026-12-26T12:00:00Z')).open).toBe(false);
    expect(getPaperSessionGate(Date.parse('2026-12-27T21:59:00Z')).open).toBe(false);
    expect(getPaperSessionGate(Date.parse('2026-12-27T22:00:00Z')).open).toBe(true);
  });

  it('uses New York daylight-saving time rather than a fixed UTC offset', () => {
    expect(getPaperSessionGate(Date.parse('2026-07-15T20:54:00Z')).open).toBe(true);
    expect(getPaperSessionGate(Date.parse('2026-07-15T20:55:00Z')).open).toBe(false);
  });
});

describe('paper position accounting', () => {
  it('opens only a simulated, risk-sized position with explicit fill assumptions', () => {
    const position = openPaperPosition(signal(), 'EMA crossover', 'demo', 10000, { ...DEFAULT_PAPER_SETTINGS, riskPercent: 1 });
    expect(position).not.toBeNull();
    expect(position?.source).toBe('demo');
    expect(position?.entry).toBeCloseTo(1.10002);
    expect(position?.units).toBeGreaterThan(0);
    expect(position?.riskAmount).toBe(100);
    expect(position?.status).toBe('open');
    expect(position?.costPips).toBe(1);
    expect(position?.slippagePips).toBe(0.2);
  });

  it('marks unrealized P&L separately from realized balance', () => {
    const position = openPaperPosition(signal(), 'EMA crossover', 'demo', 10000, DEFAULT_PAPER_SETTINGS)!;
    const mark = markPaperPosition(position, 1.101);
    expect(Number.isFinite(mark.unrealizedPnl)).toBe(true);
    expect(Number.isFinite(mark.unrealizedPips)).toBe(true);
    const state = { ...emptyPaperState(), positions: [position] };
    const metrics = getPaperMetrics(state, 1.101);
    expect(metrics.realizedPnl).toBe(0);
    expect(metrics.unrealizedPnl).toBeCloseTo(mark.unrealizedPnl);
    expect(metrics.equity).toBeCloseTo(10000 + mark.unrealizedPnl);
  });

  it('closes with slippage and round-trip costs included in P&L', () => {
    const settings = { ...DEFAULT_PAPER_SETTINGS, riskPercent: 1 };
    const position = openPaperPosition(signal(), 'EMA crossover', 'demo', 10000, settings)!;
    const closed = closePaperPosition(position, 1.102, 2, 3000, { reason: 'Target hit', status: 'target' }, 10000);
    expect(closed.position.exitPrice).toBeCloseTo(1.10198);
    expect(closed.position.pnlPips).toBeCloseTo(18.6);
    expect(closed.position.pnl).toBeGreaterThan(0);
    expect(closed.balance).toBeCloseTo(10000 + closed.position.pnl);
    expect(closed.position.balanceAfter).toBe(closed.balance);
  });

  it('never exits on the entry bar and lets target win a same-bar stop/target touch', () => {
    const position = openPaperPosition(signal(), 'EMA crossover', 'demo', 10000, DEFAULT_PAPER_SETTINGS)!;
    const candle = { open: 1.1, high: 1.103, low: 1.0985, close: 1.101, time: 2000 };
    expect(evaluatePaperExit(position, candle, 0, evaluator)).toBeNull();
    const decision = evaluatePaperExit(position, candle, 1, evaluator);
    expect(decision?.status).toBe('target');
    expect(decision?.marketPrice).toBeCloseTo(1.102);
  });

  it('keeps a stop-only candle open because stop price is only a risk reference', () => {
    const position = openPaperPosition(signal({ takeProfit: null, maxBars: null }), 'EMA crossover', 'demo', 10000, DEFAULT_PAPER_SETTINGS)!;
    const candle = { open: 1.1, high: 1.1005, low: 1.0985, close: 1.099, time: 2000 };
    expect(evaluatePaperExit(position, candle, 1, evaluator)).toBeNull();
    expect(position.status).toBe('open');
  });

  it('ignores maxBars time expiration and still allows a later target', () => {
    const position = openPaperPosition(signal({ maxBars: 2 }), 'EMA crossover', 'demo', 10000, DEFAULT_PAPER_SETTINGS)!;
    const quietCandle = { open: 1.1, high: 1.101, low: 1.0995, close: 1.1005, time: 3000 };
    expect(evaluatePaperExit(position, quietCandle, 2, evaluator)).toBeNull();
    expect(evaluatePaperExit(position, quietCandle, 20, evaluator)).toBeNull();
    const targetCandle = { ...quietCandle, high: 1.103, time: 4000 };
    expect(evaluatePaperExit(position, targetCandle, 21, evaluator)?.status).toBe('target');
  });

  it('retains mean/centre and rule-specific opposite-signal exits', () => {
    const meanPosition = openPaperPosition(signal({ takeProfit: null, centerPrice: 1.1005, maxBars: null }), 'Mean reversion', 'demo', 10000, DEFAULT_PAPER_SETTINGS)!;
    const meanCandle = { open: 1.1, high: 1.101, low: 1.1, close: 1.1005, time: 2000 };
    expect(evaluatePaperExit(meanPosition, meanCandle, 1, evaluator)).toMatchObject({ status: 'mean', reason: 'Mean/centre exit' });

    const oppositePosition = openPaperPosition(signal({ takeProfit: null, maxBars: null }), 'EMA crossover', 'demo', 10000, DEFAULT_PAPER_SETTINGS)!;
    const oppositeEvaluator = { customExit: () => 'Opposite rule signal' } as unknown as CatalogEvaluator;
    expect(evaluatePaperExit(oppositePosition, meanCandle, 1, oppositeEvaluator)).toMatchObject({ status: 'opposite', reason: 'Opposite rule signal' });
  });

  it('retains explicit manual and session-cutoff closes with distinct statuses', () => {
    const position = openPaperPosition(signal(), 'EMA crossover', 'demo', 10000, DEFAULT_PAPER_SETTINGS)!;
    const manual = closeManually(position, 1.101, 2, 3000, 10000).position;
    expect(manual).toMatchObject({ status: 'manual', exitReason: 'Closed manually from the paper lab' });
    const session = closePaperPosition(position, 1.101, 2, 3000, { reason: 'Daily session cutoff', status: 'session' }, 10000).position;
    expect(session).toMatchObject({ status: 'session', exitReason: 'Daily session cutoff' });
  });

  it('rejects invalid risk settings', () => {
    expect(validatePaperSettings({ ...DEFAULT_PAPER_SETTINGS, riskPercent: 0 })).toMatch(/risk/);
    expect(validatePaperSettings({ ...DEFAULT_PAPER_SETTINGS, maxOpenPositions: 0 })).toMatch(/position/);
    expect(validatePaperSettings(DEFAULT_PAPER_SETTINGS)).toBeNull();
  });
});
