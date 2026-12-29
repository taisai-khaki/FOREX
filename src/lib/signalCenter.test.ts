import { describe, expect, it } from 'vitest';
import type { Candle, SignalCenterSeries, Timeframe } from '../types';
import { generateMarket } from './market';
import { timeframeSeconds } from './format';
import { DEFAULT_STRATEGY } from './signals';
import { buildSignalCenterSnapshot, requiredSignalCenterBars, SIGNAL_CENTER_TIMEFRAMES, signalCenterRequestTimeframes } from './signalCenter';

const END_TIME = Date.parse('2026-12-24T12:00:00Z');
const QUALIFYING_TEMPLATE = generateMarket('EUR/USD', '1h', 360, END_TIME);

function qualifyingCandles(timeframe: Timeframe): Candle[] {
  const interval = timeframeSeconds(timeframe) * 1000;
  return QUALIFYING_TEMPLATE.map((candle, index) => ({
    ...candle,
    time: END_TIME - (QUALIFYING_TEMPLATE.length - 1 - index) * interval,
  }));
}

function flatCandles(timeframe: Timeframe, count = 100): Candle[] {
  const interval = timeframeSeconds(timeframe) * 1000;
  return Array.from({ length: count }, (_, index) => ({
    time: END_TIME - (count - 1 - index) * interval,
    open: 1.1,
    high: 1.1001,
    low: 1.0999,
    close: 1.1,
    volume: 100,
  }));
}

function frame(timeframe: Timeframe, overrides: Partial<SignalCenterSeries> = {}): SignalCenterSeries {
  const candles = overrides.candles === undefined ? flatCandles(timeframe) : overrides.candles;
  return {
    timeframe,
    candles,
    status: 'ready',
    dataKind: candles?.length ? 'biquote' : null,
    availableBars: candles?.length ?? 0,
    message: 'Controlled validated history.',
    ...overrides,
  };
}

describe('Signal center multi-timeframe snapshot', () => {
  it('declares all seven public intervals and keeps H2 separate', () => {
    expect(SIGNAL_CENTER_TIMEFRAMES).toEqual(['1m', '5m', '15m', '30m', '1h', '4h', '1d']);
    expect(signalCenterRequestTimeframes('1h')).toEqual(['1m', '5m', '15m', '30m', '4h', '1d']);
    expect(signalCenterRequestTimeframes('2h')).toEqual(['1m', '5m', '15m', '30m', '1h', '4h', '1d']);
    expect(signalCenterRequestTimeframes('2h')).not.toContain('2h');
    const snapshot = buildSignalCenterSnapshot({
      '2h': frame('2h', { candles: null, status: 'blocked', dataKind: null, availableBars: 0, message: 'H2 requires validated CSV.' }),
    }, DEFAULT_STRATEGY, 'EUR/USD');
    expect(snapshot.frames).toHaveLength(8);
    expect(snapshot.frames.find((item) => item.timeframe === '2h')?.coverage).toBe('blocked');
    expect(snapshot.frames.filter((item) => item.timeframe !== '2h').every((item) => item.coverage === 'connecting')).toBe(true);
  });

  it('distinguishes no qualifying setup, warming, unavailable, and stale history', () => {
    const qualifying = qualifyingCandles('30m');
    const fresh = buildSignalCenterSnapshot({
      '30m': frame('30m', { candles: qualifying, availableBars: qualifying.length }),
    }, DEFAULT_STRATEGY, 'EUR/USD');
    expect(fresh.liveSignals.some((signal) => signal.timeframe === '30m')).toBe(true);
    const snapshot = buildSignalCenterSnapshot({
      '1m': frame('1m'),
      '5m': frame('5m', { candles: flatCandles('5m', 10), availableBars: 10, dataKind: 'csv' }),
      '15m': frame('15m', { candles: null, status: 'error', dataKind: null, availableBars: 0 }),
      '30m': frame('30m', { candles: qualifying, status: 'stale', dataKind: 'biquote', availableBars: qualifying.length }),
    }, DEFAULT_STRATEGY, 'EUR/USD');
    expect(snapshot.frames.find((item) => item.timeframe === '1m')?.coverage).toBe('no-setup');
    expect(snapshot.frames.find((item) => item.timeframe === '5m')?.coverage).toBe('warming');
    expect(snapshot.frames.find((item) => item.timeframe === '15m')?.coverage).toBe('unavailable');
    expect(snapshot.frames.find((item) => item.timeframe === '30m')?.coverage).toBe('stale');
    expect(snapshot.liveSignals.some((signal) => signal.timeframe === '30m')).toBe(false);
    expect(snapshot.trades.some((trade) => trade.signal.timeframe === '30m')).toBe(true);
  });

  it('keeps source provenance per interval and reports mixed sources', () => {
    const snapshot = buildSignalCenterSnapshot({
      '1m': frame('1m', { dataKind: 'csv' }),
      '5m': frame('5m', { dataKind: 'biquote' }),
      '15m': frame('15m', { dataKind: 'demo' }),
    }, DEFAULT_STRATEGY, 'EUR/USD');
    expect(snapshot.dataKind).toBe('mixed');
    expect(snapshot.dataKinds).toMatchObject({ '1m': 'csv', '5m': 'biquote', '15m': 'demo' });
    expect(snapshot.frames.find((item) => item.timeframe === '1m')?.dataKind).toBe('csv');
  });

  it('uses the current strategy warm-up requirement', () => {
    const strategy = { ...DEFAULT_STRATEGY, slowEma: 80 };
    expect(requiredSignalCenterBars(strategy)).toBe(80);
    const snapshot = buildSignalCenterSnapshot({
      '1h': frame('1h', { candles: flatCandles('1h', 60), availableBars: 60 }),
    }, strategy, 'EUR/USD');
    expect(snapshot.frames.find((item) => item.timeframe === '1h')?.coverage).toBe('warming');
  });

  it('evaluates deterministic detector fixtures on every supported interval', () => {
    const series = Object.fromEntries(SIGNAL_CENTER_TIMEFRAMES.map((timeframe) => {
      const candles = qualifyingCandles(timeframe);
      return [timeframe, frame(timeframe, { candles, availableBars: candles.length })];
    })) as Partial<Record<Timeframe, SignalCenterSeries>>;
    const snapshot = buildSignalCenterSnapshot(series, DEFAULT_STRATEGY, 'EUR/USD');
    expect(snapshot.liveSignals.map((signal) => signal.timeframe).sort()).toEqual([...SIGNAL_CENTER_TIMEFRAMES].sort());
    expect(snapshot.liveSignals.every((signal) => signal.direction === 'BUY')).toBe(true);
    expect(snapshot.liveSignals.every((signal) => signal.id.includes(`-${signal.timeframe}-`))).toBe(true);
    expect(snapshot.frames.filter((item) => item.timeframe !== '2h').every((item) => item.coverage === 'ready')).toBe(true);
  });
});
