import { describe, expect, it } from 'vitest';
import type { Candle } from '../types';
import {
  getHistoricalSeriesStats,
  runCatalogBacktest,
  runCatalogComparison,
  validateHistoricalCandles,
  validateSynchronizedHistoricalSeries,
} from './catalogBacktest';
import { DEFAULT_PAPER_SETTINGS } from './paperTrading';
import { RULE_CATALOG, RULE_TIMEFRAMES, type RuleTimeframe } from './ruleCatalog';
import { CatalogEvaluator, RULE_MINIMUM_BARS } from './ruleEngine';

const HOUR = 3_600_000;

function series(count = 400, timeframe: RuleTimeframe = '1h', start = Date.parse('2026-12-24T12:00:00Z')): Candle[] {
  const milliseconds = ({ '1m': 60_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': HOUR, '2h': 7_200_000, '4h': 14_400_000 })[timeframe];
  return Array.from({ length: count }, (_, index) => {
    const open = 1.08 + Math.sin(index / 9) * 0.002 + Math.cos(index / 23) * 0.001 + index * 0.000002;
    const close = open + Math.sin(index / 4) * 0.0004;
    return {
      time: start + index * milliseconds,
      open,
      high: Math.max(open, close) + 0.0003,
      low: Math.min(open, close) - 0.0003,
      close,
      volume: 1000 + index,
    };
  });
}

function typicalSeries(count: number, timeframe: RuleTimeframe, start: number, typical: (index: number) => number): Candle[] {
  return series(count, timeframe, start).map((candle, index) => {
    const value = typical(index);
    return { ...candle, open: value, high: value + 0.0001, low: value - 0.0001, close: value };
  });
}

const allRuleIds = Array.from({ length: 72 }, (_, index) => index + 1);

describe('catalogue historical backtests', () => {
  it('runs all 72 catalogue rows without dropping blocked or not-applicable rules', () => {
    const results = runCatalogComparison(series(260), '1h', DEFAULT_PAPER_SETTINGS, 'csv', allRuleIds);
    expect(results).toHaveLength(72);
    expect(results.map((result) => result.ruleId)).toEqual(allRuleIds);
    for (const result of results) {
      expect(['ok', 'blocked', 'not-applicable']).toContain(result.status);
      expect(Number.isFinite(result.finalBalance)).toBe(true);
      expect(result.finalBalance).toBeCloseTo(result.realizedBalance + result.unrealizedPnl, 8);
      expect(result.netPnl).toBeCloseTo(result.finalBalance - result.initialBalance, 8);
      expect(result.openTrades).toBe(result.openPosition ? 1 : 0);
      for (const trade of result.trades) {
        expect(trade.exitIndex).toBeGreaterThan(trade.entryIndex);
        expect(trade.exitTime).toBeGreaterThanOrEqual(trade.entryTime);
      }
    }
  });

  it('does not change completed historical trades when future candles are appended', () => {
    const candles = series(500);
    const cut = 300;
    const full = runCatalogBacktest(candles, 19, '1h', DEFAULT_PAPER_SETTINGS, 'csv');
    const truncated = runCatalogBacktest(candles.slice(0, cut), 19, '1h', DEFAULT_PAPER_SETTINGS, 'csv');
    const completedBeforeCut = full.trades.filter((trade) => (trade.exitIndex ?? cut) < cut);
    expect(truncated.trades).toEqual(completedBeforeCut);
  });

  it('matches every evaluator at the same close when all later candles are hidden', () => {
    const seriesByTimeframe = new Map(RULE_TIMEFRAMES.filter((timeframe) => timeframe !== '2h').map((timeframe) => [timeframe, series(260, timeframe)]));
    for (const rule of RULE_CATALOG) {
      for (const timeframe of rule.timeframes) {
        if (timeframe === '2h') continue;
        const candles = seriesByTimeframe.get(timeframe)!;
        const fullEvaluator = new CatalogEvaluator(candles, timeframe);
        const cuts = [...new Set([Math.max(1, (RULE_MINIMUM_BARS[rule.id] ?? 2) - 1), 240])];
        for (const cut of cuts) {
          const prefixEvaluator = new CatalogEvaluator(candles.slice(0, cut + 1), timeframe);
          expect(fullEvaluator.evaluate(rule.id, cut), `Rule ${rule.id} ${timeframe} changed at prefix ${cut + 1}`).toEqual(prefixEvaluator.evaluate(rule.id, cut));
        }
      }
    }
  });

  it('opens a real evaluator signal and marks it separately from realized balance', () => {
    const candles = series(60, '15m', Date.parse('2026-12-24T14:00:00Z')).map((candle) => ({ ...candle, open: 1.1, high: 1.101, low: 1.099, close: 1.1 }));
    candles[59] = { ...candles[59], open: 1.102, high: 1.1035, low: 1.1005, close: 1.103 };
    const result = runCatalogBacktest(candles, 31, '15m', DEFAULT_PAPER_SETTINGS, 'csv');
    expect(result.status).toBe('ok');
    expect(result.openPosition?.entryIndex).toBe(59);
    expect(result.totalTrades).toBe(0);
    expect(result.realizedPnl).toBe(0);
    expect(result.unrealizedPnl).not.toBe(0);
    expect(result.finalBalance).toBeCloseTo(result.initialBalance + result.unrealizedPnl, 8);
  });

  it('keeps a real rule position open through stop-only and maxBars candles, then allows a same-bar target', () => {
    const interval = 15 * 60_000;
    const candles = series(60, '15m', Date.parse('2026-12-24T14:00:00Z')).map((candle) => ({ ...candle, open: 1.1, high: 1.101, low: 1.099, close: 1.1 }));
    candles[59] = { ...candles[59], open: 1.102, high: 1.1035, low: 1.1005, close: 1.103 };
    const entry = runCatalogBacktest(candles, 31, '15m', DEFAULT_PAPER_SETTINGS, 'csv');
    const open = entry.openPosition!;
    expect(open.entryIndex).toBe(59);
    expect(open.takeProfit).not.toBeNull();

    const quiet = Array.from({ length: 14 }, (_, index) => {
      const mid = open.entry;
      return {
        time: candles[candles.length - 1].time + (index + 1) * interval,
        open: mid,
        high: mid + 0.00001,
        low: index === 0 ? open.stopLoss - 0.0001 : mid - 0.00001,
        close: mid,
        volume: 1000,
      };
    });
    const unresolved = runCatalogBacktest([...candles, ...quiet], 31, '15m', DEFAULT_PAPER_SETTINGS, 'csv');
    expect(unresolved.totalTrades).toBe(0);
    expect(unresolved.openTrades).toBe(1);
    expect(unresolved.openPosition).toMatchObject({ entryIndex: 59, status: 'open', exitIndex: null, exitReason: null });

    const lastQuiet = quiet[quiet.length - 1];
    const bothLevels = {
      time: lastQuiet.time + interval,
      open: open.entry,
      high: open.takeProfit! + 0.0001,
      low: open.stopLoss - 0.0001,
      close: open.entry,
      volume: 1000,
    };
    const targeted = runCatalogBacktest([...candles, ...quiet, bothLevels], 31, '15m', DEFAULT_PAPER_SETTINGS, 'csv');
    expect(targeted.openPosition).toBeNull();
    expect(targeted.trades).toHaveLength(1);
    expect(targeted.trades[0]).toMatchObject({ status: 'target', exitIndex: candles.length + quiet.length, exitReason: 'Target hit' });
  });

  it('uses an explicit approximation instead of inventing a Friday cutoff sequence', () => {
    const entryOpen = Date.parse('2026-12-18T20:00:00Z'); // Friday 15:00 New York
    const candles = series(60, '1h', entryOpen - 58 * HOUR).map((candle) => ({ ...candle, open: 1.1, high: 1.101, low: 1.099, close: 1.1 }));
    candles[58] = { ...candles[58], open: 1.102, high: 1.1035, low: 1.1005, close: 1.103 };
    candles[59] = { ...candles[59], open: 1.103, high: 1.104, low: 1.102, close: 1.1035 };
    const result = runCatalogBacktest(candles, 31, '1h', DEFAULT_PAPER_SETTINGS, 'csv');
    expect(result.totalTrades).toBe(1);
    expect(result.trades[0].entryIndex).toBe(58);
    expect(result.trades[0].exitIndex).toBe(59);
    expect(result.trades[0].exitReason).toContain('close-price approximation');
    expect(result.trades[0].status).toBe('session');
    expect(result.sessionApproximateExits).toBe(1);
    expect(result.sessionBoundaryBars).toBeGreaterThan(0);
  });

  it('returns explicit blocked and not-applicable results instead of fabricated trades', () => {
    expect(runCatalogBacktest(series(), 1, '1h', DEFAULT_PAPER_SETTINGS, 'csv').status).toBe('blocked');
    expect(runCatalogBacktest(series(260, '2h'), 23, '2h', DEFAULT_PAPER_SETTINGS, 'csv').status).toBe('blocked');
    expect(runCatalogBacktest(series(260, '4h'), 19, '4h', DEFAULT_PAPER_SETTINGS, 'csv').status).toBe('not-applicable');
  });

  it('rejects duplicate, misaligned, and unverifiable candle intervals', () => {
    const candles = series(60);
    const duplicate = candles.map((candle) => ({ ...candle }));
    duplicate[10].time = duplicate[9].time;
    expect(validateHistoricalCandles(duplicate, '1h')).toMatch(/unique|aligned/);
    expect(validateHistoricalCandles(series(60, '15m'), '1h')).toMatch(/not aligned/);
    const sparse = series(60, '2h');
    expect(validateHistoricalCandles(sparse, '1h')).toMatch(/no adjacent pair/);
    expect(validateHistoricalCandles(candles, '1h')).toBeNull();
  });

  it('retains and reports weekend gaps and explicit backfilled bars', () => {
    const candles = series(60);
    const gapped = [...candles.slice(0, 30), ...candles.slice(30).map((candle) => ({ ...candle, time: candle.time + 48 * HOUR }))];
    gapped[20] = { ...gapped[20], backfilled: true };
    expect(validateHistoricalCandles(gapped, '1h')).toBeNull();
    expect(getHistoricalSeriesStats(gapped, '1h')).toMatchObject({ gapCount: 1, backfilledCount: 1 });
  });

  it('validates Rule 29 lookback at the first simulated bar even when the latest window is fresh', () => {
    const start = Date.parse('2026-01-01T00:00:00Z');
    const base = typicalSeries(62, '5m', start, (index) => index === 58 ? 1.0 : 1.2);
    const alignedHigher = typicalSeries(61, '1h', start - 24 * HOUR, (index) => index === 27 ? 1.2 : 1.1);
    // Remove the H1 bar closing at 01:00. Sixty ordered candles remain, the
    // latest M5 setup is fresh, but the first simulated 13-bar window is not.
    const gappedHigher = [...alignedHigher.slice(0, 24), ...alignedHigher.slice(25)];
    expect(gappedHigher).toHaveLength(60);
    expect(validateHistoricalCandles(gappedHigher, '1h')).toBeNull();
    const gapped = { candles: gappedHigher, timeframe: '1h' as const };
    expect(validateSynchronizedHistoricalSeries(base, '5m', { candles: alignedHigher, timeframe: '1h' }, 29, 32)).toBeNull();
    expect(validateSynchronizedHistoricalSeries(base, '5m', gapped, 29, 61)).toBeNull();
    expect(validateSynchronizedHistoricalSeries(base, '5m', gapped, 29, 32)).toMatch(/no fresh completed 1h/);
    const result = runCatalogBacktest(base, 29, '5m', DEFAULT_PAPER_SETTINGS, 'csv', gapped);
    expect(result.status).toBe('blocked');
    expect(result.reason).toMatch(/no fresh completed 1h/);
    expect(result.totalTrades + result.openTrades).toBe(0);
  });

  it('runs Rule 30 with a validated H4/M15 window and blocks missing or stale pairs', () => {
    const start = Date.parse('2026-01-01T00:00:00Z');
    const base = typicalSeries(81, '15m', start, () => 1.1);
    base[78] = { ...base[78], open: 1.1005, high: 1.1015, low: 1.0995, close: 1.101 };
    base[79] = { ...base[79], open: 1.1015, high: 1.1022, low: 1.1008, close: 1.102 };
    base[80] = { ...base[80], open: 1.1025, high: 1.1035, low: 1.1025, close: 1.103 };
    const higher = typicalSeries(80, '4h', start - 60 * 4 * HOUR, (index) => 1.05 + index * 0.0005);
    const synchronized = { candles: higher, timeframe: '4h' as const, label: 'Controlled paired H4 fixture' };
    expect(validateSynchronizedHistoricalSeries(base, '15m', synchronized, 30, 20)).toBeNull();

    const full = runCatalogBacktest(base, 30, '15m', DEFAULT_PAPER_SETTINGS, 'csv', synchronized);
    expect(full.status).toBe('ok');
    expect(full.synchronizedTimeframe).toBe('4h');
    expect(full.synchronizedCandles).toBe(80);
    expect(full.synchronizedLabel).toBe('Controlled paired H4 fixture');
    expect(full.totalTrades + full.openTrades).toBeGreaterThan(0);

    const truncated = runCatalogBacktest(base.slice(0, 80), 30, '15m', DEFAULT_PAPER_SETTINGS, 'csv', synchronized);
    expect(truncated.status).toBe('ok');
    expect(truncated.openPosition).toEqual(full.openPosition);
    expect(truncated.trades).toEqual(full.trades);

    const missing = runCatalogBacktest(base, 30, '15m', DEFAULT_PAPER_SETTINGS, 'csv');
    expect(missing.status).toBe('blocked');
    expect(missing.reason).toMatch(/H4/);
    const stale = runCatalogBacktest(base, 30, '15m', DEFAULT_PAPER_SETTINGS, 'csv', { ...synchronized, candles: higher.slice(0, -20) });
    expect(stale.status).toBe('blocked');
    expect(stale.reason).toMatch(/no fresh completed|Need at least/);
  });
});
