import { describe, expect, it } from 'vitest';
import { TIMEFRAMES } from '../types';
import { timeframeSeconds } from './format';
import { generateMarket } from './market';

const END_TIME = Date.parse('2026-12-24T17:00:00Z');

describe('closed-candle demo series', () => {
  it('keeps history byte-for-byte stable when a new closed candle is appended', () => {
    const initial = generateMarket('EUR/USD', '1h', 360, END_TIME);
    const appended = generateMarket('EUR/USD', '1h', 361, END_TIME + 3_600_000);
    expect(appended.slice(0, 360)).toEqual(initial);
    expect(appended).toHaveLength(361);
    expect(appended[360].time).toBeGreaterThan(initial[359].time);
  });

  it('does not manufacture a new candle on a refresh inside the same interval', () => {
    const initial = generateMarket('EUR/USD', '1h', 360, END_TIME);
    expect(generateMarket('EUR/USD', '1h', 360, END_TIME + 12_000)).toEqual(initial);
  });

  it('ends at a closed-bar boundary for every supported demo interval', () => {
    for (const timeframe of TIMEFRAMES) {
      const interval = timeframeSeconds(timeframe) * 1000;
      const endTime = Math.floor(END_TIME / interval) * interval;
      const series = generateMarket('EUR/USD', timeframe, 360, endTime);
      const latest = series[series.length - 1];
      expect(latest.time + interval).toBe(endTime);
      expect(series.every((candle) => candle.high >= Math.max(candle.open, candle.close) && candle.low <= Math.min(candle.open, candle.close))).toBe(true);
    }
  });
});
