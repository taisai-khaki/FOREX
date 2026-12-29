import { describe, expect, it } from 'vitest';
import {
  addLocalDays,
  getZonedParts,
  hasCalendarHoliday,
  isLocalWeekday,
  localSessionStart,
  zonedDateKey,
  zonedDateTimeToUtc,
  zonedMinutes,
} from './sessionTime';
import type { EconomicCalendarEvent } from './economicCalendar';

describe('session clocks', () => {
  it('converts London and New York boundaries across DST changes', () => {
    const londonSummer = zonedDateTimeToUtc('2026-07-15', 7 * 60, 'Europe/London')!;
    const londonWinter = zonedDateTimeToUtc('2026-12-15', 7 * 60, 'Europe/London')!;
    expect(new Date(londonSummer).toISOString()).toBe('2026-07-15T06:00:00.000Z');
    expect(new Date(londonWinter).toISOString()).toBe('2026-12-15T07:00:00.000Z');
    const newYorkSummer = zonedDateTimeToUtc('2026-07-15', 8 * 60, 'America/New_York')!;
    const newYorkWinter = zonedDateTimeToUtc('2026-12-15', 8 * 60, 'America/New_York')!;
    expect(new Date(newYorkSummer).toISOString()).toBe('2026-07-15T12:00:00.000Z');
    expect(new Date(newYorkWinter).toISOString()).toBe('2026-12-15T13:00:00.000Z');
    expect(zonedMinutes(londonSummer, 'Europe/London')).toBe(7 * 60);
    expect(zonedDateKey(newYorkWinter, 'America/New_York')).toBe('2026-12-15');
  });

  it('round-trips zone parts and local calendar arithmetic', () => {
    const timestamp = Date.parse('2026-03-08T13:00:00Z');
    expect(getZonedParts(timestamp, 'America/New_York')).toMatchObject({ year: 2026, month: 3, day: 8, hour: 9, minute: 0 });
    expect(addLocalDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addLocalDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(isLocalWeekday('2026-12-24')).toBe(true);
    expect(isLocalWeekday('2026-12-27')).toBe(false);
  });

  it('finds the current New York 17:00 session boundary', () => {
    const before = Date.parse('2026-12-15T21:59:00Z');
    const after = Date.parse('2026-12-15T22:01:00Z');
    expect(localSessionStart(before, 'America/New_York')).toBe(zonedDateTimeToUtc('2026-12-14', 17 * 60, 'America/New_York'));
    expect(localSessionStart(after, 'America/New_York')).toBe(zonedDateTimeToUtc('2026-12-15', 17 * 60, 'America/New_York'));
  });

  it('uses explicit calendar holiday rows rather than assuming every weekday is normal', () => {
    const holiday: EconomicCalendarEvent = {
      id: 'h1', eventId: 'h1', time: '2026-12-25T00:00:00Z', period: null,
      countryCode: 'GB', currency: 'GBP', name: 'Christmas Day', importance: 'low', type: 'holiday',
      sector: null, unit: null, multiplier: null, digits: null, actual: null, forecast: null,
      previous: null, revisedPrevious: null, revision: 0, timeMode: 'date', sourceUrl: null, source: 'biquote',
    };
    expect(hasCalendarHoliday([holiday], '2026-12-25', 'Europe/London', ['GB'])).toBe(true);
    expect(hasCalendarHoliday([holiday], '2026-12-25', 'Europe/London', ['US'])).toBe(false);
    expect(hasCalendarHoliday([], '2026-12-25', 'Europe/London', ['GB'])).toBe(false);
  });
});
