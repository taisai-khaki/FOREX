import { describe, expect, it } from 'vitest';
import type { Candle } from '../types';
import { ruleTimeframeMilliseconds, type RuleTimeframe } from './ruleCatalog';
import type { ObservedEconomicEvent } from './economicCalendar';
import type { PublicRuleContext } from './publicRuleTypes';
import {
  evalPublic01,
  evalPublic02,
  evalPublic07,
  evalPublic08,
  evalPublic09,
  evalPublic10,
  evalPublic11,
  evalPublic12,
  evalPublic16,
  evalPublic17,
  evalPublic18,
  evalPublic25,
} from './publicSessionRules';
import { PUBLIC_SIGNAL_ONLY_RULE_IDS } from './publicRuleEngine';

function bar(time: number, open = 1.1, close = open, high = Math.max(open, close) + 0.00005, low = Math.min(open, close) - 0.00005): Candle {
  return { time, open, high, low, close, volume: 100 };
}

function series(timeframe: RuleTimeframe, start: string, count: number): Candle[] {
  const begin = Date.parse(start);
  const interval = ruleTimeframeMilliseconds(timeframe);
  return Array.from({ length: count }, (_, index) => bar(begin + index * interval));
}

function context(candles: Candle[], timeframe: RuleTimeframe, index = candles.length - 1, calendar: ObservedEconomicEvent[] = []): PublicRuleContext {
  return { candles, index, timeframe, calendar, calendarReady: true, now: Date.parse('2026-12-24T23:00:00Z') };
}

function holiday(date: string, countryCode = 'GB'): ObservedEconomicEvent {
  return {
    id: `holiday-${countryCode}-${date}`, eventId: `holiday-${countryCode}`, time: `${date}T00:00:00Z`, period: null,
    countryCode, currency: countryCode === 'GB' ? 'GBP' : 'USD', name: 'Test Holiday', importance: 'low', type: 'holiday',
    sector: null, unit: null, multiplier: null, digits: null, actual: null, forecast: null, previous: null,
    revisedPrevious: null, revision: 0, timeMode: 'date', sourceUrl: null, source: 'biquote',
    firstObservedAt: 0, firstActual: null, firstActualObservedAt: null, preReleaseForecast: null, preReleaseForecastObservedAt: null,
  };
}

describe('public session signal-only evaluators', () => {
  it('registers exactly the 16 intended public drafts', () => {
    expect(PUBLIC_SIGNAL_ONLY_RULE_IDS).toEqual([1, 2, 7, 8, 9, 10, 11, 12, 16, 17, 18, 25, 61, 62, 63, 64]);
  });

  it('detects London and New York time boundaries only on the exact closed H1 bar', () => {
    const london = [bar(Date.parse('2026-12-24T06:00:00Z'))];
    expect(evalPublic01(context(london, '1h')).signal?.direction).toBe('SELL');
    expect(evalPublic01(context(london, '1h', 0, [holiday('2026-12-24')])).status).toBe('none');
    const newYork = [bar(Date.parse('2026-12-24T12:00:00Z'))];
    expect(evalPublic02(context(newYork, '1h')).signal?.direction).toBe('BUY');
    const wrongBar = [bar(Date.parse('2026-12-24T07:00:00Z'))];
    expect(evalPublic01(context(wrongBar, '1h')).status).toBe('none');
  });

  it('freezes the London range, emits the first breakout once, and hides later candles', () => {
    const candles = series('15m', '2026-12-24T00:00:00Z', 45);
    candles[32] = bar(candles[32].time, 1.1, 1.101, 1.1015, 1.0995);
    candles[33] = bar(candles[33].time, 1.101, 1.102, 1.1025, 1.1006);
    const first = evalPublic07(context(candles, '15m', 32));
    expect(first.signal?.direction).toBe('BUY');
    expect(evalPublic07(context(candles, '15m', 33)).status).toBe('none');
    expect(evalPublic07(context(candles.slice(0, 33), '15m', 32))).toEqual(first);
  });

  it('requires two successive bars entirely beyond the fixed-GMT buffer', () => {
    const candles = series('5m', '2026-12-24T07:00:00Z', 14);
    for (const index of [12, 13]) candles[index] = bar(candles[index].time, 1.102, 1.1025, 1.103, 1.102);
    expect(evalPublic08(context(candles, '5m', 12)).status).toBe('none');
    expect(evalPublic08(context(candles, '5m', 13)).signal?.direction).toBe('BUY');
  });

  it('distinguishes a London retest from a failed breakout', () => {
    const retest = series('5m', '2026-12-24T00:00:00Z', 98);
    retest[96] = bar(retest[96].time, 1.1005, 1.101, 1.1015, 1.1);
    retest[97] = bar(retest[97].time, 1.1008, 1.1008, 1.1012, 1.1);
    expect(evalPublic09(context(retest, '5m')).signal?.direction).toBe('BUY');

    const failed = series('5m', '2026-12-24T00:00:00Z', 98);
    failed[96] = bar(failed[96].time, 1.1005, 1.101, 1.1015, 1.1);
    failed[97] = bar(failed[97].time, 1.1002, 1.1, 1.1002, 1.0998);
    expect(evalPublic10(context(failed, '5m')).signal?.direction).toBe('SELL');
  });

  it('uses the New York 08:00–08:30 range and first breakout', () => {
    const candles = series('5m', '2026-12-24T12:00:00Z', 20);
    candles[18] = bar(candles[18].time, 1.1, 1.101, 1.1015, 1.0995);
    candles[19] = bar(candles[19].time, 1.101, 1.102, 1.1025, 1.1005);
    expect(evalPublic11(context(candles, '5m', 18)).signal?.direction).toBe('BUY');
    expect(evalPublic11(context(candles, '5m', 19)).status).toBe('none');
  });

  it('requires an ATR-sized London impulse before the opening-range break', () => {
    const candles = series('15m', '2026-12-24T00:00:00Z', 40);
    candles[33] = bar(candles[33].time, 1.1, 1.102, 1.1025, 1.0995);
    candles[34] = bar(candles[34].time, 1.102, 1.103, 1.1035, 1.1015);
    const result = evalPublic12(context(candles, '15m', 34));
    expect(result.signal?.direction).toBe('BUY');
    expect(result.signal?.stopLoss).toBeLessThan(result.signal!.price);
  });

  it('validates a complete prior New York session before prior-high and pivot alerts', () => {
    const candles = series('15m', '2026-12-23T22:00:00Z', 97);
    candles[96] = bar(candles[96].time, 1.1, 1.101, 1.1015, 1.099);
    expect(evalPublic16(context(candles, '15m')).signal?.direction).toBe('BUY');
    const incomplete = candles.filter((_, index) => index !== 20);
    expect(evalPublic16(context(incomplete, '15m')).status).toBe('insufficient');

    const rejection = series('15m', '2026-12-23T22:00:00Z', 97);
    rejection[96] = bar(rejection[96].time, 1.09998, 1.09997, 1.09999, 1.099);
    expect(evalPublic17(context(rejection, '15m')).signal?.direction).toBe('BUY');
  });

  it('uses prior-session R1/R2 for the M30 pivot breakout', () => {
    const candles = series('30m', '2026-12-23T22:00:00Z', 49);
    candles[48] = bar(candles[48].time, 1.10006, 1.10007, 1.10008, 1.09995);
    const result = evalPublic18(context(candles, '30m'));
    expect(result.signal?.direction).toBe('BUY');
    expect(result.signal?.takeProfit).toBeGreaterThan(result.signal!.price);
  });

  it('finds only closed-candle Momo trigger touches and remains prefix-stable', () => {
    let seed = 17;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const candles: Candle[] = [];
    let close = 1.1;
    const start = Date.parse('2026-12-01T00:00:00Z');
    for (let index = 0; index < 600; index += 1) {
      const open = close;
      close = open + (random() - 0.5) * 0.0016 + Math.sin(index / 18) * 0.00025;
      candles.push(bar(start + index * 300000, open, close, Math.max(open, close) + 0.00025, Math.min(open, close) - 0.00025));
    }
    const signals = candles.map((_, index) => index >= 40 ? evalPublic25(context(candles, '5m', index)) : null)
      .filter((result) => result?.status === 'signal');
    expect(signals.length).toBeGreaterThan(0);
    const firstIndex = candles.findIndex((_, index) => index >= 40 && evalPublic25(context(candles, '5m', index)).status === 'signal');
    const full = evalPublic25(context(candles, '5m', firstIndex));
    const prefix = evalPublic25(context(candles.slice(0, firstIndex + 1), '5m', firstIndex));
    expect(prefix).toEqual(full);
    expect(full.signal?.approximation).toBe(true);
  });
});
