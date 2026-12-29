import { describe, expect, it } from 'vitest';
import {
  mergeCalendarObservations,
  parseBiquoteCalendar,
  type EconomicCalendarEvent,
} from './economicCalendar';

function event(overrides: Partial<EconomicCalendarEvent> = {}): EconomicCalendarEvent {
  return {
    id: 'a:1', eventId: 'a:cpi', time: '2026-12-24T13:30:00Z', period: null,
    countryCode: 'US', currency: 'USD', name: 'Core CPI m/m', importance: 'high',
    type: 'indicator', sector: 'prices', unit: 'percent', multiplier: 'none', digits: 1,
    actual: null, forecast: 0.2, previous: 0.2, revisedPrevious: null, revision: 0,
    timeMode: 'exact', sourceUrl: null, source: 'biquote', ...overrides,
  };
}

describe('public economic calendar', () => {
  it('validates rows and preserves null as unpublished rather than zero', () => {
    const parsed = parseBiquoteCalendar([event({ actual: null, forecast: 0 })]);
    expect(parsed[0].actual).toBeNull();
    expect(parsed[0].forecast).toBe(0);
    expect(() => parseBiquoteCalendar([event({ actual: '0.2' as unknown as number })])).toThrow(/actual/);
    expect(() => parseBiquoteCalendar([event({ time: 'not-a-date' })])).toThrow(/timestamp/);
    expect(() => parseBiquoteCalendar({})).toThrow(/calendar/);
  });

  it('freezes a forecast observed before release and the first observed actual', () => {
    const before = Date.parse('2026-12-24T13:29:00Z');
    const release = Date.parse('2026-12-24T13:30:00Z');
    const after = Date.parse('2026-12-24T13:31:00Z');
    const first = mergeCalendarObservations([], [event()], before);
    expect(first[0].preReleaseForecast).toBe(0.2);
    const released = mergeCalendarObservations(first, [event({ actual: 0.3, forecast: 9.9 })], after);
    expect(released[0].preReleaseForecast).toBe(0.2);
    expect(released[0].actual).toBe(0.3);
    expect(released[0].firstActual).toBe(0.3);
    expect(released[0].firstActualObservedAt).toBe(after);
    expect(released[0].firstActualObservedAt).toBeGreaterThanOrEqual(release);
  });

  it('does not backdate a revised actual onto the first print timestamp', () => {
    const before = Date.parse('2026-12-24T13:29:00Z');
    const firstPrint = Date.parse('2026-12-24T13:31:00Z');
    const revision = Date.parse('2026-12-24T15:00:00Z');
    const prior = mergeCalendarObservations([], [event()], before);
    const released = mergeCalendarObservations(prior, [event({ actual: 0.3 })], firstPrint);
    const revised = mergeCalendarObservations(released, [event({ actual: 0.4, revision: 1 })], revision);
    expect(revised[0].actual).toBe(0.4);
    expect(revised[0].firstActual).toBe(0.3);
    expect(revised[0].firstActualObservedAt).toBe(firstPrint);
    expect(revised[0].preReleaseForecast).toBe(0.2);
  });

  it('does not backdate a forecast first seen after release', () => {
    const after = Date.parse('2026-12-24T13:31:00Z');
    const observed = mergeCalendarObservations([], [event({ actual: 0.3, forecast: 0.2 })], after);
    expect(observed[0].preReleaseForecast).toBeNull();
    expect(observed[0].preReleaseForecastObservedAt).toBeNull();
    expect(observed[0].firstActualObservedAt).toBe(after);
  });

  it('resets vintage state when a release identity or schedule changes', () => {
    const before = Date.parse('2026-12-24T13:29:00Z');
    const prior = mergeCalendarObservations([], [event()], before);
    const moved = mergeCalendarObservations(prior, [event({ time: '2026-12-24T14:30:00Z' })], before);
    expect(moved[0].preReleaseForecast).toBe(0.2);
    expect(moved[0].firstObservedAt).toBe(before);
    const replaced = mergeCalendarObservations(prior, [event({ id: 'a:2', actual: 0.4 })], Date.parse('2026-12-24T13:31:00Z'));
    expect(replaced).toHaveLength(2);
    expect(replaced.find((item) => item.id === 'a:2')?.preReleaseForecast).toBeNull();
  });
});
