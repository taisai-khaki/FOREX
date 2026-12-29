import { describe, expect, it } from 'vitest';
import type { Candle } from '../types';
import { RULE_CATALOG, getRuleDefinition, ruleTimeframeMilliseconds, type RuleTimeframe } from './ruleCatalog';
import {
  emptyLiveSeries,
  evaluateLiveRule,
  getLiveRuleVariants,
  getLiveVariantReadiness,
  getPublicLiveBlockedRuleCount,
  getPublicLiveEvaluatorCount,
  mergeLiveCandles,
  nextLiveCandleIndices,
  type LiveDataContext,
} from './liveRuleEngine';

function candles(timeframe: RuleTimeframe, count: number, endTime: number): Candle[] {
  const interval = ruleTimeframeMilliseconds(timeframe);
  return Array.from({ length: count }, (_, index) => {
    const open = 1.1 + index * 0.00001;
    const close = open + 0.00002;
    return {
      time: endTime - (count - 1 - index) * interval,
      open,
      close,
      high: Math.max(open, close) + 0.00003,
      low: Math.min(open, close) - 0.00003,
      volume: 100,
    };
  });
}

function context(overrides: Partial<LiveDataContext> = {}): LiveDataContext {
  return { series: {}, calendar: [], calendarStatus: 'idle', calendarError: null, running: true, now: Date.parse('2026-12-24T12:00:00Z'), ...overrides };
}

function readySeries(timeframe: RuleTimeframe, count = 60, endTime = Date.parse('2026-12-24T06:00:00Z')) {
  return { ...emptyLiveSeries(timeframe), candles: candles(timeframe, count, endTime), status: 'ready' as const, updatedAt: endTime };
}

describe('combined public live rule engine', () => {
  it('reports 60 evaluator drafts and 12 honestly blocked rules, not all 72', () => {
    expect(getPublicLiveEvaluatorCount()).toBe(60);
    expect(getPublicLiveBlockedRuleCount()).toBe(12);
    expect(RULE_CATALOG).toHaveLength(72);
  });

  it('creates every declared rule/timeframe variant with explicit readiness', () => {
    const variants = getLiveRuleVariants(context());
    expect(variants).toHaveLength(RULE_CATALOG.flatMap((rule) => rule.timeframes).length);
    const unsupported = getLiveVariantReadiness(getRuleDefinition(65)!, '5m', context());
    expect(unsupported.status).toBe('blocked');
    expect(unsupported.reason).toMatch(/OIS|public-data/i);
    const h2 = getLiveVariantReadiness(getRuleDefinition(23)!, '2h', context({ series: { '2h': readySeries('2h') } }));
    expect(h2.status).toBe('blocked');
    expect(h2.reason).toMatch(/H2/);
  });

  it('isolates synchronized companion readiness from unrelated rules', () => {
    const base = readySeries('5m');
    const withoutCompanion = getLiveVariantReadiness(getRuleDefinition(29)!, '5m', context({ series: { '5m': base } }));
    expect(withoutCompanion.status).toBe('warming');
    expect(withoutCompanion.reason).toMatch(/companion|H1|1h/i);
    const withCompanion = getLiveVariantReadiness(getRuleDefinition(29)!, '5m', context({ series: { '5m': base, '1h': readySeries('1h') } }));
    expect(withCompanion.status).toBe('ready');
    const unrelated = getLiveVariantReadiness(getRuleDefinition(14)!, '5m', context({ series: { '5m': base } }));
    expect(unrelated.status).toBe('ready');
  });

  it('requires a ready calendar only for calendar-dependent public drafts', () => {
    const series = { '1h': readySeries('1h') };
    const waiting = getLiveVariantReadiness(getRuleDefinition(1)!, '1h', context({ series, calendarStatus: 'loading' }));
    expect(waiting.status).toBe('warming');
    const failed = getLiveVariantReadiness(getRuleDefinition(1)!, '1h', context({ series, calendarStatus: 'error', calendarError: 'Calendar unavailable' }));
    expect(failed.status).toBe('blocked');
    const ready = getLiveVariantReadiness(getRuleDefinition(1)!, '1h', context({ series, calendarStatus: 'ready' }));
    expect(ready.status).toBe('approximation');
    const independent = getLiveVariantReadiness(getRuleDefinition(8)!, '5m', context({ series: { '5m': readySeries('5m') }, calendarStatus: 'error' }));
    expect(independent.status).toBe('approximation');
  });

  it('maps a public time-boundary evaluation to a de-duplicable signal-only detection', () => {
    const state = readySeries('1h', 60, Date.parse('2026-12-24T06:00:00Z'));
    const data = context({ series: { '1h': state }, calendarStatus: 'ready' });
    const result = evaluateLiveRule(1, '1h', 59, data);
    expect(result.status).toBe('signal');
    expect(result.detection).toMatchObject({ ruleId: 1, direction: 'SELL', timeframe: '1h', evaluatorKind: 'public-signal-only', approximation: true });
    expect(result.detection?.id).toBe(`1:1h:${state.candles[59].time}:SELL`);
    expect(result.detection?.candleCloseTime).toBe(Date.parse('2026-12-24T07:00:00Z'));
  });

  it('merges rolling responses by timestamp and identifies only newer closes', () => {
    const original = candles('5m', 60, Date.parse('2026-12-24T06:00:00Z'));
    const next = candles('5m', 2, Date.parse('2026-12-24T06:05:00Z'));
    const merged = mergeLiveCandles(original, [next[1], next[0], original[59]]);
    expect(merged).toHaveLength(61);
    expect(merged[merged.length - 1].time).toBe(next[1].time);
    expect(nextLiveCandleIndices(merged, original[59].time)).toEqual([60]);
    expect(nextLiveCandleIndices(merged, undefined)).toEqual([]);
  });
});
