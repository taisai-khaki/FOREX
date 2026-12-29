import { describe, expect, it } from 'vitest';
import type { Candle } from '../types';
import type { ObservedEconomicEvent } from './economicCalendar';
import { ruleTimeframeMilliseconds, type RuleTimeframe } from './ruleCatalog';
import type { PublicRuleContext } from './publicRuleTypes';
import { evalPublic61, evalPublic62, evalPublic63, evalPublic64 } from './publicEconomicRules';

const RELEASE = Date.parse('2026-12-24T13:30:00Z');

function bar(time: number, open = 1.1, close = open, high = Math.max(open, close) + 0.00005, low = Math.min(open, close) - 0.00005): Candle {
  return { time, open, high, low, close, volume: 100 };
}

function series(timeframe: RuleTimeframe, count: number): Candle[] {
  const interval = ruleTimeframeMilliseconds(timeframe);
  const start = RELEASE - 60 * interval;
  return Array.from({ length: count }, (_, index) => bar(start + index * interval));
}

function event(overrides: Partial<ObservedEconomicEvent> = {}): ObservedEconomicEvent {
  const actual = overrides.actual === undefined ? 0.3 : overrides.actual;
  return {
    id: 'a:1', eventId: 'a:event', time: new Date(RELEASE).toISOString(), period: null,
    countryCode: 'US', currency: 'USD', name: 'Nonfarm Payrolls', importance: 'high', type: 'indicator',
    sector: 'jobs', unit: 'percent', multiplier: 'none', digits: 1, actual, forecast: 0.2,
    previous: 0.2, revisedPrevious: null, revision: 0, timeMode: 'exact', sourceUrl: null, source: 'biquote',
    firstObservedAt: RELEASE - 60000, firstActual: actual, firstActualObservedAt: RELEASE + 1000,
    preReleaseForecast: 0.2, preReleaseForecastObservedAt: RELEASE - 60000,
    ...overrides,
  };
}

function context(candles: Candle[], timeframe: RuleTimeframe, calendar: ObservedEconomicEvent[], index = candles.length - 1): PublicRuleContext {
  return { candles, index, timeframe, calendar, calendarReady: true, now: RELEASE + 3600000 };
}

describe('public economic signal-only evaluators', () => {
  it('detects the first post-payroll inside-bar break and suppresses later repeats', () => {
    const candles = series('15m', 64);
    candles[60] = bar(candles[60].time, 1.1, 1.1005, 1.101, 1.099);
    candles[61] = bar(candles[61].time, 1.1002, 1.1, 1.1005, 1.0995);
    candles[62] = bar(candles[62].time, 1.1, 1.1006, 1.1007, 1.0999);
    candles[63] = bar(candles[63].time, 1.1006, 1.1007, 1.1008, 1.1005);
    const payroll = event();
    expect(evalPublic61(context(candles, '15m', [payroll], 62)).signal?.direction).toBe('BUY');
    expect(evalPublic61(context(candles, '15m', [payroll], 63)).status).toBe('none');
  });

  it('requires an ATR-sized payroll leg before the V reversal', () => {
    const candles = series('5m', 63);
    candles[60] = bar(candles[60].time, 1.1, 1.0999, 1.10005, 1.0998);
    candles[61] = bar(candles[61].time, 1.0999, 1.0998, 1.1, 1.0997);
    candles[62] = bar(candles[62].time, 1.0998, 1.1001, 1.1002, 1.0997);
    const result = evalPublic62(context(candles, '5m', [event()]));
    expect(result.signal?.direction).toBe('BUY');
    expect(result.signal?.timestamp).toBeGreaterThanOrEqual(candles[62].time + 300000);

    const flat = series('5m', 63);
    expect(evalPublic62(context(flat, '5m', [event()])).status).toBe('none');
  });

  it('uses the captured core CPI forecast and rejects an opposing headline surprise', () => {
    const candles = series('5m', 62);
    candles[60] = bar(candles[60].time, 1.1, 1.0995, 1.1001, 1.099);
    candles[61] = bar(candles[61].time, 1.0995, 1.0985, 1.0996, 1.098);
    const core = event({ id: 'core', eventId: 'core', name: 'Core CPI m/m', actual: 0.3, preReleaseForecast: 0.2 });
    const headline = event({ id: 'headline', eventId: 'headline', name: 'CPI m/m', actual: 0.3, preReleaseForecast: 0.2 });
    expect(evalPublic63(context(candles, '5m', [core, headline])).signal?.direction).toBe('SELL');
    const opposing = event({ id: 'headline', eventId: 'headline', name: 'CPI m/m', actual: 0.1, preReleaseForecast: 0.2 });
    expect(evalPublic63(context(candles, '5m', [core, opposing])).status).toBe('none');
  });

  it('does not treat a forecast first seen after release as pre-release consensus', () => {
    const candles = series('5m', 62);
    candles[60] = bar(candles[60].time, 1.1, 1.0995, 1.1001, 1.099);
    candles[61] = bar(candles[61].time, 1.0995, 1.0985, 1.0996, 1.098);
    const core = event({ id: 'core', name: 'Core CPI m/m', preReleaseForecast: null, preReleaseForecastObservedAt: null });
    const headline = event({ id: 'headline', name: 'CPI m/m' });
    expect(evalPublic63(context(candles, '5m', [core, headline])).status).toBe('none');
  });

  it('labels a late actual observation with a later alert timestamp instead of backdating it', () => {
    const candles = series('5m', 62);
    candles[60] = bar(candles[60].time, 1.1, 1.0995, 1.1001, 1.099);
    candles[61] = bar(candles[61].time, 1.0995, 1.0985, 1.0996, 1.098);
    const late = RELEASE + 3600000;
    const core = event({ id: 'core', name: 'Core CPI m/m', firstActualObservedAt: late });
    const headline = event({ id: 'headline', name: 'CPI m/m', firstActualObservedAt: late });
    const result = evalPublic63(context(candles, '5m', [core, headline]));
    expect(result.status).toBe('signal');
    expect(result.signal?.timestamp).toBe(late);
    expect(result.signal?.timestamp).toBeGreaterThan(candles[61].time + 300000);
  });

  it('does not let a later observed release mask the event for an earlier confirmation close', () => {
    const candles = series('5m', 62);
    candles[60] = bar(candles[60].time, 1.1, 1.0995, 1.1001, 1.099);
    candles[61] = bar(candles[61].time, 1.0995, 1.0985, 1.0996, 1.098);
    const core = event({ id: 'core', eventId: 'core', name: 'Core CPI m/m', actual: 0.3, preReleaseForecast: 0.2 });
    const headline = event({ id: 'headline', eventId: 'headline', name: 'CPI m/m', actual: 0.3, preReleaseForecast: 0.2 });
    const laterTime = RELEASE + 1800000;
    const laterCore = event({
      id: 'later-core', eventId: 'later-core', name: 'Core CPI m/m', time: new Date(laterTime).toISOString(),
      firstObservedAt: laterTime - 60000, firstActualObservedAt: laterTime + 1000,
      preReleaseForecastObservedAt: laterTime - 60000,
    });
    const laterHeadline = event({
      id: 'later-headline', eventId: 'later-headline', name: 'CPI m/m', time: new Date(laterTime).toISOString(),
      firstObservedAt: laterTime - 60000, firstActualObservedAt: laterTime + 1000,
      preReleaseForecastObservedAt: laterTime - 60000,
    });
    const result = evalPublic63(context(candles, '5m', [core, headline, laterCore, laterHeadline], 61));
    expect(result.status).toBe('signal');
    expect(result.signal?.direction).toBe('SELL');
    expect(result.signal?.timestamp).toBe(RELEASE + 600000);
  });

  it('requires explicit flash HICP headline/core rows for the euro inflation rule', () => {
    const candles = series('5m', 62);
    candles[60] = bar(candles[60].time, 1.1, 1.1005, 1.101, 1.0995);
    candles[61] = bar(candles[61].time, 1.1005, 1.1012, 1.1013, 1.1004);
    const headline = event({ id: 'eu-headline', countryCode: 'EU', currency: 'EUR', name: 'Flash HICP y/y', actual: 3.6, preReleaseForecast: 3.5 });
    const core = event({ id: 'eu-core', countryCode: 'EU', currency: 'EUR', name: 'Flash Core HICP y/y', actual: 3.4, preReleaseForecast: 3.3 });
    expect(evalPublic64(context(candles, '5m', [headline, core])).signal?.direction).toBe('BUY');
    const generic = event({ id: 'generic', countryCode: 'EU', currency: 'EUR', name: 'CPI y/y', actual: 3.6, preReleaseForecast: 3.5 });
    expect(evalPublic64(context(candles, '5m', [generic, core])).status).toBe('none');
  });
});
