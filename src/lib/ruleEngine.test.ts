import { describe, expect, it } from 'vitest';
import type { Candle } from '../types';
import { RULE_CATALOG, RULE_TIMEFRAMES, ruleTimeframeMilliseconds, type RuleTimeframe } from './ruleCatalog';
import { CatalogEvaluator, findCompletedHigherTimeframeBar, getRuleReadiness, type SynchronizedSeries } from './ruleEngine';

function typicalCandles(count: number, timeframe: RuleTimeframe, start: number, typical: (index: number) => number): Candle[] {
  const interval = ruleTimeframeMilliseconds(timeframe);
  return Array.from({ length: count }, (_, index) => {
    const value = typical(index);
    return {
      time: start + index * interval,
      open: value,
      high: value + 0.0001,
      low: value - 0.0001,
      close: value,
      volume: 100,
    };
  });
}

function candles(count = 260, timeframe: RuleTimeframe = '1h'): Candle[] {
  const seconds = ({ '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400 })[timeframe];
  return Array.from({ length: count }, (_, index) => {
    const open = 1.08 + Math.sin(index / 8) * 0.002 + Math.cos(index / 21) * 0.001 + index * 0.000001;
    const close = open + Math.sin(index / 3) * 0.00035;
    return {
      time: Date.parse('2026-01-01T00:00:00Z') + index * seconds * 1000,
      open,
      high: Math.max(open, close) + 0.00025 + (index % 4) * 0.00003,
      low: Math.min(open, close) - 0.00022 - (index % 3) * 0.00003,
      close,
      volume: 100 + (index * 17) % 500,
    };
  });
}

describe('72-rule research catalogue', () => {
  it('contains every numbered rule exactly once and preserves definition metadata', () => {
    expect(RULE_CATALOG).toHaveLength(72);
    expect(RULE_CATALOG.map((rule) => rule.id)).toEqual(Array.from({ length: 72 }, (_, index) => index + 1));
    expect(new Set(RULE_CATALOG.map((rule) => rule.name)).size).toBe(72);
    for (const rule of RULE_CATALOG) {
      expect(rule.entry.length).toBeGreaterThan(20);
      expect(rule.exit.length).toBeGreaterThan(10);
      expect(rule.inputs.length).toBeGreaterThan(0);
      expect(rule.timeframes.length).toBeGreaterThan(0);
    }
    expect(RULE_CATALOG.filter((rule) => rule.evaluation !== 'definition' && rule.dataStatus === 'available')).toHaveLength(44);
  });

  it('runs every enabled evaluator without throwing across its supported timeframes', () => {
    for (const timeframe of RULE_TIMEFRAMES) {
      const series = candles(260, timeframe);
      const evaluator = new CatalogEvaluator(series, timeframe);
      for (const rule of RULE_CATALOG.filter((item) => item.evaluation !== 'definition' && item.dataStatus === 'available')) {
        const evaluation = evaluator.evaluate(rule.id, series.length - 1);
        expect(['signal', 'none', 'insufficient', 'blocked', 'not-applicable']).toContain(evaluation.status);
        if (evaluation.status === 'signal') {
          expect(Number.isFinite(evaluation.signal?.entry)).toBe(true);
          expect(Number.isFinite(evaluation.signal?.stopLoss)).toBe(true);
          expect(evaluation.signal?.ruleId).toBe(rule.id);
        }
      }
    }
  });

  it('does not use future candles when evaluating an earlier close', () => {
    const original = candles(180, '1h');
    const changed = original.map((candle, index) => index <= 120 ? { ...candle } : { ...candle, open: 1.4, high: 1.5, low: 1.3, close: 1.45 });
    const left = new CatalogEvaluator(original, '1h');
    const right = new CatalogEvaluator(changed, '1h');
    for (const rule of RULE_CATALOG.filter((item) => item.evaluation !== 'definition' && item.dataStatus === 'available' && item.timeframes.includes('1h'))) {
      expect(right.evaluate(rule.id, 120)).toEqual(left.evaluate(rule.id, 120));
    }
  });

  it('blocks missing external inputs and unsupported H2 instead of inventing signals', () => {
    const evaluator = new CatalogEvaluator(candles(), '1h');
    expect(evaluator.evaluate(1).status).toBe('blocked');
    for (const rule of RULE_CATALOG.filter((item) => item.evaluation === 'definition')) {
      const timeframe = rule.timeframes.find((item) => item !== '2h');
      if (timeframe) {
        const supportedEvaluator = new CatalogEvaluator(candles(260, timeframe), timeframe);
        expect(supportedEvaluator.evaluate(rule.id).status, `Rule ${rule.id} must remain blocked`).toBe('blocked');
      }
    }
    expect(evaluator.evaluate(25).status).toBe('not-applicable');
    expect(getRuleReadiness(RULE_CATALOG[24], '1h').status).toBe('not-applicable');
    const h2 = new CatalogEvaluator(candles(260, '2h'), '2h');
    expect(h2.evaluate(23).status).toBe('blocked');
    expect(getRuleReadiness(RULE_CATALOG[22], '2h').status).toBe('blocked');
  });

  it('blocks insufficient indicator history until enough closes are retained', () => {
    const shortEvaluator = new CatalogEvaluator(candles(200, '1h'), '1h');
    expect(shortEvaluator.evaluate(39).status).toBe('blocked');
    expect(shortEvaluator.evaluate(39).reason).toMatch(/201/);
    const enoughEvaluator = new CatalogEvaluator(candles(201, '1h'), '1h');
    expect(enoughEvaluator.evaluate(39).status).not.toBe('blocked');
    expect(getRuleReadiness(RULE_CATALOG[38], '1h', 168).status).toBe('blocked');
  });

  it('detects a real EMA crossover on a closed candle', () => {
    const series = candles(100, '1h').map((candle, index) => {
      const close = index < 55 ? 1.12 - index * 0.0004 : 1.098 + (index - 55) * 0.0004;
      return { ...candle, open: close - 0.0001, close, high: close + 0.0002, low: close - 0.0002 };
    });
    const evaluator = new CatalogEvaluator(series, '1h');
    const signals = series.map((_, index) => evaluator.evaluate(19, index)).filter((result) => result.status === 'signal');
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.some((result) => result.signal?.direction === 'BUY')).toBe(true);
    for (const result of signals) {
      const signal = result.signal!;
      expect(signal.timestamp).toBe(series[signal.entryIndex].time + 3_600_000);
      expect(signal.oppositeSignal).toBe(true);
    }
  });

  it('calculates NR7 targets from the actual stop distance and consumes the first break', () => {
    const series = candles(31, '15m').map((candle) => ({ ...candle, open: 1.1, high: 1.101, low: 1.099, close: 1.1 }));
    series[28] = { ...series[28], open: 1.1, high: 1.1005, low: 1.0995, close: 1.1 };
    series[29] = { ...series[29], open: 1.1006, high: 1.101, low: 1.1004, close: 1.1008 };
    series[30] = { ...series[30], open: 1.1009, high: 1.1012, low: 1.1007, close: 1.101 };
    const evaluator = new CatalogEvaluator(series, '15m');
    const evaluation = evaluator.evaluate(35, 29);
    expect(evaluation.status).toBe('signal');
    const signal = evaluation.signal!;
    const risk = signal.entry - signal.stopLoss;
    expect(signal.stopLoss).toBeCloseTo(1.0995, 8);
    expect(signal.takeProfit).toBeCloseTo(signal.entry + risk * 1.5, 8);
    expect(signal.timestamp).toBe(series[29].time + 900_000);
    expect(evaluator.evaluate(35, 30).status).toBe('none');
  });

  it('does not add an opposite-entry exit to a plain trend-exit rule', () => {
    const series = candles(30, '15m').map((candle) => ({ ...candle, open: 1.1, high: 1.101, low: 1.099, close: 1.1 }));
    series[29] = { ...series[29], open: 1.102, high: 1.1035, low: 1.1005, close: 1.103 };
    const evaluation = new CatalogEvaluator(series, '15m').evaluate(31, 29);
    expect(evaluation.status).toBe('signal');
    expect(evaluation.signal?.oppositeSignal).toBe(false);
  });
});

describe('synchronized higher-timeframe evaluators', () => {
  const start = Date.parse('2026-01-01T00:00:00Z');

  function rule29Fixture(direction: 'BUY' | 'SELL') {
    const base = typicalCandles(62, '5m', start, (index) => {
      if (index === 58) return direction === 'BUY' ? 1.0 : 1.2;
      return direction === 'BUY' ? 1.2 : 1.0;
    });
    const higher = typicalCandles(60, '1h', start - 24 * 3_600_000, (index) => {
      if (index === 27) return direction === 'BUY' ? 1.2 : 1.0;
      return 1.1;
    });
    return { base, higher };
  }

  it('aligns only fresh completed higher-timeframe bars and rejects stale or forming bars', () => {
    const base = typicalCandles(1, '5m', start, () => 1.1);
    const completed = typicalCandles(1, '1h', start - 3_600_000, () => 1.1);
    const stale = typicalCandles(1, '1h', start - 2 * 3_600_000, () => 1.1);
    const forming = typicalCandles(1, '1h', start, () => 1.1);
    expect(findCompletedHigherTimeframeBar(base, '5m', 0, completed, '1h')).toBe(0);
    expect(findCompletedHigherTimeframeBar(base, '5m', 0, stale, '1h')).toBe(-1);
    expect(findCompletedHigherTimeframeBar(base, '5m', 0, forming, '1h')).toBe(-1);
  });

  it('implements Rule 29 BUY and SELL state without using future H1 or M5 candles', () => {
    for (const direction of ['BUY', 'SELL'] as const) {
      const { base, higher } = rule29Fixture(direction);
      const synchronized: SynchronizedSeries = { candles: higher, timeframe: '1h' };
      const evaluator = new CatalogEvaluator(base, '5m', synchronized);
      const evaluation = evaluator.evaluate(29, 59);
      expect(evaluation.status, `${direction} Rule 29 fixture`).toBe('signal');
      expect(evaluation.signal?.direction).toBe(direction);
      expect(evaluation.signal?.triggerIndex).toBe(58);
      const higherIndex = findCompletedHigherTimeframeBar(base, '5m', 59, higher, '1h');
      expect(higherIndex).toBeGreaterThanOrEqual(27);

      const changedBase = base.map((candle, index) => index > 59 ? { ...candle, open: 1.5, high: 1.6, low: 1.4, close: 1.5 } : candle);
      const changedHigher = higher.map((candle, index) => index > higherIndex ? { ...candle, open: 0.5, high: 0.6, low: 0.4, close: 0.5 } : candle);
      const changed = new CatalogEvaluator(changedBase, '5m', { candles: changedHigher, timeframe: '1h' }).evaluate(29, 59);
      expect(changed).toEqual(evaluation);
    }
  });

  it('keeps Rule 29 blocked when synchronized H1 data is missing, wrong, or stale', () => {
    const { base, higher } = rule29Fixture('BUY');
    expect(new CatalogEvaluator(base, '5m').evaluate(29, 59).status).toBe('blocked');
    expect(new CatalogEvaluator(base, '5m', { candles: higher, timeframe: '4h' }).evaluate(29, 59).status).toBe('blocked');
    expect(new CatalogEvaluator(base, '5m', { candles: higher, timeframe: '1h', stale: true }).evaluate(29, 59).status).toBe('blocked');
  });

  it('implements Rule 30 only on the immediately confirming M15 bar without future H4 leakage', () => {
    const base = typicalCandles(81, '15m', start, () => 1.1);
    base[78] = { ...base[78], open: 1.1005, high: 1.1015, low: 1.0995, close: 1.101 };
    base[79] = { ...base[79], open: 1.1015, high: 1.1022, low: 1.1008, close: 1.102 };
    const higher = typicalCandles(80, '4h', start - 60 * 4 * 3_600_000, (index) => 1.05 + index * 0.0005);
    const synchronized: SynchronizedSeries = { candles: higher, timeframe: '4h' };
    const evaluation = new CatalogEvaluator(base, '15m', synchronized).evaluate(30, 79);
    expect(evaluation.status).toBe('signal');
    expect(evaluation.signal?.direction).toBe('BUY');
    expect(evaluation.signal?.triggerIndex).toBe(78);
    expect(evaluation.signal?.entryIndex).toBe(79);
    expect(new CatalogEvaluator(base, '15m', synchronized).evaluate(30, 80).status).not.toBe('signal');

    const higherIndex = findCompletedHigherTimeframeBar(base, '15m', 79, higher, '4h');
    const changedBase = base.map((candle, index) => index > 79 ? { ...candle, open: 1.5, high: 1.6, low: 1.4, close: 1.5 } : candle);
    const changedHigher = higher.map((candle, index) => index > higherIndex ? { ...candle, open: 0.5, high: 0.6, low: 0.4, close: 0.5 } : candle);
    expect(new CatalogEvaluator(changedBase, '15m', { candles: changedHigher, timeframe: '4h' }).evaluate(30, 79)).toEqual(evaluation);
    expect(new CatalogEvaluator(base, '15m').evaluate(30, 79).status).toBe('blocked');
  });
});
