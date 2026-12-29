import { describe, expect, it } from 'vitest';
import type { Candle, MarketQuote } from '../types';
import type { EconomicCalendarEvent } from './economicCalendar';
import { LiveMonitor } from './liveMonitor';
import { getLiveVariantReadiness } from './liveRuleEngine';
import { getRuleDefinition, ruleTimeframeMilliseconds, type RuleTimeframe } from './ruleCatalog';

const RELEASE = Date.parse('2026-12-24T13:30:00Z');

function quote(): MarketQuote {
  return {
    symbol: 'EURUSD', mid: 1.1, bid: 1.09995, ask: 1.10005, spread: 0.0001,
    timestamp: RELEASE, source: 'Controlled test', marketState: 'open', stale: false,
    quoteAgeSeconds: 1, dayDiffPercent: 0,
  };
}

function bar(time: number, open = 1.1, close = open, high = Math.max(open, close) + 0.00005, low = Math.min(open, close) - 0.00005): Candle {
  return { time, open, high, low, close, volume: 100 };
}

function series(timeframe: RuleTimeframe, count: number, lastOpen: number): Candle[] {
  const interval = ruleTimeframeMilliseconds(timeframe);
  return Array.from({ length: count }, (_, index) => bar(lastOpen - (count - 1 - index) * interval));
}

function typicalCandles(timeframe: RuleTimeframe, count: number, start: number, value: (index: number) => number = () => 1.1): Candle[] {
  const interval = ruleTimeframeMilliseconds(timeframe);
  return Array.from({ length: count }, (_, index) => {
    const price = value(index);
    return bar(start + index * interval, price);
  });
}

function calendarEvent(overrides: Partial<EconomicCalendarEvent> = {}): EconomicCalendarEvent {
  return {
    id: 'core', eventId: 'core', time: new Date(RELEASE).toISOString(), period: null,
    countryCode: 'US', currency: 'USD', name: 'Core CPI m/m', importance: 'high', type: 'indicator',
    sector: 'prices', unit: 'percent', multiplier: 'none', digits: 1, actual: null, forecast: 0.2,
    previous: 0.2, revisedPrevious: null, revision: 0, timeMode: 'exact', sourceUrl: null, source: 'biquote',
    ...overrides,
  };
}

describe('LiveMonitor closed-candle state', () => {
  it('does not backfill the startup window and de-duplicates a later boundary alert', () => {
    const now = Date.parse('2026-12-24T06:00:00Z');
    const monitor = new LiveMonitor(now);
    monitor.applyCalendarSuccess([calendarEvent()], now);
    monitor.applyQuoteSuccess('live', quote(), now);
    const initial = series('1h', 60, now - ruleTimeframeMilliseconds('1h'));
    expect(monitor.applyHistorySuccess('1h', initial, now)).toHaveLength(0);
    const next = bar(Date.parse('2026-12-25T06:00:00Z'));
    const detections = monitor.applyHistorySuccess('1h', [next], Date.parse('2026-12-25T07:00:00Z'));
    expect(detections.find((item) => item.ruleId === 1)?.direction).toBe('SELL');
    expect(monitor.applyHistorySuccess('1h', [next], Date.parse('2026-12-25T07:00:01Z'))).toHaveLength(0);
  });

  it('holds a new close while the quote is stale and releases it once fresh', () => {
    const initialTime = Date.parse('2026-12-24T06:00:00Z');
    const monitor = new LiveMonitor(initialTime);
    monitor.applyCalendarSuccess([calendarEvent()], initialTime);
    monitor.applyQuoteSuccess('live', quote(), initialTime);
    monitor.applyHistorySuccess('1h', series('1h', 60, initialTime - ruleTimeframeMilliseconds('1h')), initialTime);
    monitor.applyQuoteSuccess('stale', quote(), initialTime + 1000);
    const next = bar(Date.parse('2026-12-25T06:00:00Z'));
    expect(monitor.applyHistorySuccess('1h', [next], Date.parse('2026-12-25T07:00:00Z'))).toHaveLength(0);
    const released = monitor.applyQuoteSuccess('live', quote(), Date.parse('2026-12-25T07:05:00Z'));
    expect(released.find((item) => item.ruleId === 1)?.direction).toBe('SELL');
  });

  it('re-evaluates an eligible close when a timely forecast and late actual arrive separately', () => {
    const monitor = new LiveMonitor(RELEASE - 60000);
    const preCore = calendarEvent();
    const preHeadline = calendarEvent({ id: 'headline', eventId: 'headline', name: 'CPI m/m' });
    monitor.applyCalendarSuccess([preCore, preHeadline], RELEASE - 60000);
    monitor.applyQuoteSuccess('live', quote(), RELEASE - 60000);
    const initial = series('5m', 60, RELEASE - 600000);
    monitor.applyHistorySuccess('5m', initial, RELEASE - 60000);

    const releaseBar = bar(RELEASE, 1.1, 1.0995, 1.1001, 1.099);
    const nextBar = bar(RELEASE + 300000, 1.0995, 1.0985, 1.0996, 1.098);
    const laterBar = bar(RELEASE + 600000, 1.0985, 1.098, 1.0986, 1.0979);
    const beforeActual = monitor.applyHistorySuccess('5m', [releaseBar, nextBar, laterBar], RELEASE + 900000);
    expect(beforeActual.some((item) => item.ruleId === 63)).toBe(false);

    const late = RELEASE + 1200000;
    const actualCore = calendarEvent({ actual: 0.3 });
    const actualHeadline = calendarEvent({ id: 'headline', eventId: 'headline', name: 'CPI m/m', actual: 0.3 });
    const detections = monitor.applyCalendarSuccess([actualCore, actualHeadline], late);
    const signal = detections.find((item) => item.ruleId === 63);
    expect(signal?.direction).toBe('SELL');
    expect(signal?.timestamp).toBe(late);
    expect(signal?.candleCloseTime).toBe(RELEASE + 600000);
    expect(monitor.applyCalendarSuccess([actualCore, actualHeadline], late + 1000).some((item) => item.ruleId === 63)).toBe(false);
  });

  it('marks only the failed timeframe stale and retains validated candles', () => {
    const now = Date.parse('2026-12-24T06:00:00Z');
    const monitor = new LiveMonitor(now);
    monitor.applyQuoteSuccess('live', quote(), now);
    monitor.applyHistorySuccess('5m', series('5m', 60, now - ruleTimeframeMilliseconds('5m')), now);
    monitor.applyHistorySuccess('1h', series('1h', 60, now - ruleTimeframeMilliseconds('1h')), now);
    monitor.applyHistoryFailure('5m', 'Controlled M5 failure', now + 1000);
    const snapshot = monitor.getSnapshot();
    expect(snapshot.context.series['5m']?.candles).toHaveLength(60);
    expect(snapshot.context.series['5m']?.status).toBe('stale');
    expect(getLiveVariantReadiness(getRuleDefinition(14)!, '5m', snapshot.context).status).toBe('blocked');
    expect(getLiveVariantReadiness(getRuleDefinition(19)!, '1h', snapshot.context).status).toBe('ready');
  });

  it('removes withdrawn rows on complete windows and blocks an empty calendar response', () => {
    const now = Date.parse('2026-12-24T06:00:00Z');
    const monitor = new LiveMonitor(now);
    const core = calendarEvent();
    const headline = calendarEvent({ id: 'headline', eventId: 'headline', name: 'CPI m/m' });
    monitor.applyCalendarSuccess([core, headline], now);
    expect(monitor.getSnapshot().context.calendar.map((event) => event.id)).toEqual(['core', 'headline']);
    monitor.applyCalendarSuccess([core], now + 1000);
    expect(monitor.getSnapshot().context.calendar.map((event) => event.id)).toEqual(['core']);
    expect(monitor.applyCalendarSuccess([], now + 2000)).toHaveLength(0);
    expect(monitor.getSnapshot().context.calendarStatus).toBe('error');
    expect(monitor.getSnapshot().context.calendarError).toMatch(/empty/);
    monitor.applyCalendarSuccess([headline], now + 3000);
    expect(monitor.getSnapshot().context.calendar.map((event) => event.id)).toEqual(['headline']);
    expect(monitor.getSnapshot().context.calendarStatus).toBe('ready');
  });

  it('emits detections through the monitor for M1, M5, M15, M30, and H4 fixtures', () => {
    const endTime = Date.parse('2026-12-24T08:00:00Z');
    const now = Date.parse('2026-12-24T13:00:00Z');
    const engulfing = (candles: Candle[]) => {
      candles[58] = bar(candles[58].time, 1.1002, 1.1, 1.1002, 1.0999);
      candles[59] = bar(candles[59].time, 1.0999, 1.1003, 1.1003, 1.0998);
    };
    const cases: Array<{ timeframe: RuleTimeframe; ruleId: number; prepare: (candles: Candle[]) => void }> = [
      { timeframe: '1m', ruleId: 57, prepare: (candles) => { candles[59] = bar(candles[59].time, 1.1, 1.10002, 1.10005, 1.0995); } },
      { timeframe: '5m', ruleId: 14, prepare: (candles) => {
        candles[58] = bar(candles[58].time, 1.1, 1.1001, 1.1001, 1.1);
        candles[59] = bar(candles[59].time, 1.1001, 1.1002, 1.1003, 1.0999);
      } },
      { timeframe: '15m', ruleId: 43, prepare: engulfing },
      { timeframe: '30m', ruleId: 27, prepare: (candles) => { candles[59] = bar(candles[59].time, 1.1, 1.1002, 1.1003, 1.0999); } },
      { timeframe: '4h', ruleId: 43, prepare: engulfing },
    ];

    for (const testCase of cases) {
      const candles = series(testCase.timeframe, 60, endTime);
      testCase.prepare(candles);
      const monitor = new LiveMonitor(now);
      monitor.applyCalendarSuccess([calendarEvent()], now);
      monitor.applyQuoteSuccess('live', { ...quote(), timestamp: now }, now);
      expect(monitor.applyHistorySuccess(testCase.timeframe, candles.slice(0, -1), now)).toHaveLength(0);
      const detections = monitor.applyHistorySuccess(testCase.timeframe, candles.slice(-1), now + 1000);
      const signal = detections.find((item) => item.ruleId === testCase.ruleId);
      expect(signal, `${testCase.timeframe} Rule ${testCase.ruleId} did not emit: ${JSON.stringify(detections)}`).toBeDefined();
      expect(signal?.timeframe).toBe(testCase.timeframe);
      expect(signal?.candleTime).toBe(candles[59].time);
    }
  });

  it('rejects a future-dated closed flag without discarding validated history', () => {
    const now = Date.parse('2026-12-24T06:00:00Z');
    const monitor = new LiveMonitor(now);
    monitor.applyQuoteSuccess('live', quote(), now);
    const initial = series('5m', 60, now - ruleTimeframeMilliseconds('5m'));
    expect(monitor.applyHistorySuccess('5m', initial, now)).toHaveLength(0);
    const detections = monitor.applyHistorySuccess('5m', [bar(now)], now + 1000);
    const state = monitor.getSnapshot().context.series['5m'];
    expect(detections).toHaveLength(0);
    expect(state?.candles).toHaveLength(60);
    expect(state?.status).toBe('stale');
    expect(state?.error).toMatch(/not an aligned candle already closed/);
  });

  it('re-evaluates every recent eligible base close when a late companion arrives, once', () => {
    const start = Date.parse('2026-01-01T00:00:00Z');
    const now = Date.parse('2026-01-06T00:00:00Z');
    const base = typicalCandles('15m', 81, start);
    base[78] = { ...base[78], open: 1.1005, high: 1.1015, low: 1.0995, close: 1.101 };
    base[79] = { ...base[79], open: 1.1015, high: 1.1022, low: 1.1008, close: 1.102 };
    const higher = typicalCandles('4h', 80, start - 60 * 4 * 3_600_000, (index) => 1.05 + index * 0.0005);
    const monitor = new LiveMonitor(now);
    monitor.applyQuoteSuccess('live', quote(), now);
    monitor.applyHistorySuccess('15m', base.slice(0, 79), now);
    expect(monitor.applyHistorySuccess('15m', base.slice(79), now + 1000).some((item) => item.ruleId === 30)).toBe(false);

    const detections = monitor.applyHistorySuccess('4h', higher, now + 2000);
    const signal = detections.find((item) => item.ruleId === 30);
    expect(signal?.direction).toBe('BUY');
    expect(signal?.candleTime).toBe(base[79].time);
    expect(monitor.applyHistorySuccess('4h', higher, now + 3000).some((item) => item.ruleId === 30)).toBe(false);
    monitor.applyHistoryFailure('4h', 'Controlled companion outage', now + 4000);
    expect(monitor.applyHistorySuccess('4h', higher, now + 5000).some((item) => item.ruleId === 30)).toBe(false);
  });
});
