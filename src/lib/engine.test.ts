import { describe, expect, it } from 'vitest';
import type { Candle, IndicatorPoint, Signal } from '../types';
import { PAIRS } from '../types';
import { ema, rsi } from './indicators';
import { createCsvTemplate, generateMarket, parseCandleCsv } from './market';
import { analyzeMarket, DEFAULT_STRATEGY, detectSignal, evaluateSignal, validateStrategy } from './signals';
import { runBacktest } from './backtest';

const END_TIME = Date.parse('2026-12-24T12:00:00Z');

function candle(time: number, open: number, high: number, low: number, close: number): Candle {
  return { time, open, high, low, close, volume: 1000 };
}

function point(overrides: Partial<IndicatorPoint> = {}): IndicatorPoint {
  return {
    emaFast: 1.095,
    emaSlow: 1.09,
    rsi: 60,
    macd: 0.002,
    macdSignal: 0.001,
    macdHistogram: 0.001,
    atr: 0.01,
    ...overrides,
  };
}

describe('indicator math', () => {
  it('seeds EMA with an SMA and then applies the standard smoothing factor', () => {
    const result = ema([1, 2, 3, 4, 5, 6], 3);
    expect(result[0]).toBeNaN();
    expect(result[1]).toBeNaN();
    expect(result[2]).toBe(2);
    expect(result[3]).toBe(3);
    expect(result[4]).toBe(4);
    expect(result[5]).toBe(5);
  });

  it('handles persistent RSI gains and losses without division-by-zero errors', () => {
    const rising = Array.from({ length: 20 }, (_, i) => candle(i, i, i + 1, i - 1, i + 1));
    const falling = Array.from({ length: 20 }, (_, i) => candle(i, 20 - i, 21 - i, 19 - i, 19 - i));
    expect(rsi(rising, 14)[14]).toBe(100);
    expect(rsi(falling, 14)[14]).toBe(0);
  });
});

describe('signal detection', () => {
  const candles = Array.from({ length: 60 }, (_, i) => candle(i * 3600000, 1.08 + i * 0.0001, 1.09 + i * 0.0001, 1.07 + i * 0.0001, 1.1));
  const points = candles.map(() => point());

  it('creates a buy setup with ATR stop and R-multiple target', () => {
    const signal = detectSignal(candles, points, 59, DEFAULT_STRATEGY, 'EUR/USD', '1h');
    expect(signal?.direction).toBe('BUY');
    expect(signal?.stopLoss).toBeCloseTo(1.085, 8);
    expect(signal?.takeProfit).toBeCloseTo(1.13, 8);
    expect(signal?.rewardRisk).toBe(2);
    expect(signal?.reasons).toHaveLength(3);
  });

  it('respects direction and minimum-confidence filters', () => {
    expect(detectSignal(candles, points, 59, { ...DEFAULT_STRATEGY, direction: 'SELL' }, 'EUR/USD', '1h')).toBeNull();
    expect(detectSignal(candles, points, 59, { ...DEFAULT_STRATEGY, minConfidence: 97 }, 'EUR/USD', '1h')).toBeNull();
  });

  it('does not emit a setup when MACD confirmation disagrees', () => {
    const bearishPoints = candles.map(() => point({ macdHistogram: -0.001 }));
    expect(detectSignal(candles, bearishPoints, 59, DEFAULT_STRATEGY, 'EUR/USD', '1h')).toBeNull();
  });

  it('provides an actionable default demo setup and deterministic candles', () => {
    const first = generateMarket('EUR/USD', '1h', 360, END_TIME);
    const second = generateMarket('EUR/USD', '1h', 360, END_TIME);
    expect(first).toEqual(second);
    const analysis = analyzeMarket(first, DEFAULT_STRATEGY, 'EUR/USD', '1h');
    expect(analysis.signal?.direction).toBe('BUY');
  });
});

describe('trade evaluation and backtesting', () => {
  const entrySignal: Signal = {
    id: 'test-signal',
    pair: 'EUR/USD',
    timeframe: '1h',
    direction: 'BUY',
    timestamp: 10 * 3600000,
    entryIndex: 10,
    entry: 100,
    stopLoss: 95,
    takeProfit: 110,
    confidence: 80,
    rewardRisk: 2,
    reasons: [],
    indicators: point(),
  };

  it('never uses the entry candle as an exit candle', () => {
    const candles = Array.from({ length: 13 }, (_, i) => candle(i * 3600000, 100, 100, 100, 100));
    candles[10] = candle(10 * 3600000, 100, 1000, 1, 100);
    candles[11] = candle(11 * 3600000, 100, 111, 96, 108);
    const trade = evaluateSignal(candles, entrySignal, 2);
    expect(trade.status).toBe('target');
    expect(trade.exitIndex).toBe(11);
    expect(trade.pnlR).toBeCloseTo(2);
  });

  it('keeps a stop-only position active instead of realizing a loss', () => {
    const candles = Array.from({ length: 13 }, (_, i) => candle(i * 3600000, 100, 100, 100, 100));
    candles[11] = candle(11 * 3600000, 100, 105, 94, 100);
    const trade = evaluateSignal(candles, entrySignal, 10);
    expect(trade.status).toBe('active');
    expect(trade.exitIndex).toBe(12);
    expect(trade.exitPrice).toBe(100);
    expect(trade.pnlR).toBe(0);
  });

  it('ignores maxBars and keeps a time-only position active', () => {
    const candles = Array.from({ length: 16 }, (_, i) => candle(i * 3600000, 100, 101, 99, 100));
    const trade = evaluateSignal(candles, entrySignal, 2);
    expect(trade.status).toBe('active');
    expect(trade.exitIndex).toBe(15);
    expect(trade.exitPrice).toBe(100);
  });

  it('allows the target to close when stop and target share a candle', () => {
    const candles = Array.from({ length: 13 }, (_, i) => candle(i * 3600000, 100, 100, 100, 100));
    candles[11] = candle(11 * 3600000, 100, 111, 94, 100);
    const trade = evaluateSignal(candles, entrySignal, 2);
    expect(trade.status).toBe('target');
    expect(trade.exitIndex).toBe(11);
    expect(trade.exitPrice).toBe(110);
    expect(trade.pnlR).toBe(2);
  });

  it('keeps backtest equity reconciled and entries non-overlapping', () => {
    const candles = generateMarket('EUR/USD', '1h', 720, END_TIME);
    const result = runBacktest(candles, DEFAULT_STRATEGY, 'EUR/USD', '1h', 10000);
    const pnlSum = result.trades.reduce((sum, trade) => sum + trade.pnl, 0);
    expect(result.finalBalance).toBeCloseTo(10000 + pnlSum, 6);
    expect(result.equity[result.equity.length - 1].balance).toBeCloseTo(result.finalBalance, 6);
    for (let i = 0; i < result.trades.length; i += 1) {
      const trade = result.trades[i];
      expect(trade.exitIndex).toBeGreaterThan(trade.signal.entryIndex);
      if (i > 0) expect(trade.signal.entryIndex).toBeGreaterThan(result.trades[i - 1].exitIndex);
    }
  });
});

describe('market data and CSV validation', () => {
  it('generates all watched pairs with valid OHLC ranges', () => {
    for (const pair of PAIRS) {
      const candles = generateMarket(pair, '1h', 360, END_TIME);
      expect(candles).toHaveLength(360);
      for (const item of candles) {
        expect(item.high).toBeGreaterThanOrEqual(Math.max(item.open, item.close));
        expect(item.low).toBeLessThanOrEqual(Math.min(item.open, item.close));
      }
    }
  });

  it('round-trips the downloadable CSV template', () => {
    const candles = parseCandleCsv(createCsvTemplate());
    expect(candles).toHaveLength(360);
    expect(candles[0].time).toBeLessThan(candles[1].time);
  });

  it('rejects malformed OHLC ranges and short histories', () => {
    expect(() => parseCandleCsv('time,open,high,low,close\n2026-01-01,1,0.5,0.2,1')).toThrow();
    expect(() => parseCandleCsv('time,open,high,low,close\n2026-01-01,1,2,0.5,1.5\n2026-01-02,1.5,2,1,1.2')).toThrow(/at least 60/i);
  });

  it('rejects invalid volumes and non-positive prices', () => {
    const header = 'time,open,high,low,close,volume\n';
    const validRow = '2026-01-01,1,2,0.5,1.5,100';
    const invalidVolume = validRow.replace(',100', ',nope');
    const invalidPrice = validRow.replace(',1,2,0.5,1.5,', ',0,2,0.5,1.5,');
    expect(() => parseCandleCsv(`${header}${invalidVolume}\n${validRow}`)).toThrow(/volume/i);
    expect(() => parseCandleCsv(`${header}${invalidPrice}\n${validRow}`)).toThrow(/OHLC/i);
  });
});

describe('strategy validation', () => {
  it('accepts the defaults and rejects invalid periods, thresholds, and risk', () => {
    expect(validateStrategy(DEFAULT_STRATEGY)).toBeNull();
    expect(validateStrategy({ ...DEFAULT_STRATEGY, fastEma: 60 })).toMatch(/Fast EMA/);
    expect(validateStrategy({ ...DEFAULT_STRATEGY, rsiPeriod: 2.5 })).toMatch(/whole numbers/);
    expect(validateStrategy({ ...DEFAULT_STRATEGY, rsiBuy: 40 })).toMatch(/RSI/);
    expect(validateStrategy({ ...DEFAULT_STRATEGY, riskPercent: 0 })).toMatch(/Risk per trade/);
  });
});
