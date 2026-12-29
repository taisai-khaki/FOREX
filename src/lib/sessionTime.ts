import { isHolidayEvent, type EconomicCalendarEvent } from './economicCalendar';
import { ruleTimeframeMilliseconds, type RuleTimeframe } from './ruleCatalog';
import type { Candle } from '../types';

export type SessionTimeZone = 'UTC' | 'Europe/London' | 'America/New_York' | 'Europe/Paris' | 'Asia/Tokyo';

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: SessionTimeZone): Intl.DateTimeFormat {
  const existing = formatters.get(timeZone);
  if (existing) return existing;
  const created = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  formatters.set(timeZone, created);
  return created;
}

export function getZonedParts(timestamp: number, timeZone: SessionTimeZone): ZonedParts {
  const values: Record<string, number> = {};
  for (const part of formatter(timeZone).formatToParts(new Date(timestamp))) {
    if (part.type === 'year' || part.type === 'month' || part.type === 'day' || part.type === 'hour' || part.type === 'minute') {
      values[part.type] = Number(part.value);
    }
  }
  if (![values.year, values.month, values.day, values.hour, values.minute].every(Number.isFinite)) {
    throw new Error(`Unable to validate the ${timeZone} session clock.`);
  }
  return { year: values.year, month: values.month, day: values.day, hour: values.hour, minute: values.minute };
}

export function zonedDateKey(timestamp: number, timeZone: SessionTimeZone): string {
  const parts = getZonedParts(timestamp, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

export function zonedMinutes(timestamp: number, timeZone: SessionTimeZone): number {
  const parts = getZonedParts(timestamp, timeZone);
  return parts.hour * 60 + parts.minute;
}

export function localDateWeekday(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function isLocalWeekday(dateKey: string): boolean {
  const weekday = localDateWeekday(dateKey);
  return weekday >= 1 && weekday <= 5;
}

export function addLocalDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Convert an unambiguous local wall-clock boundary to UTC, including DST offsets. */
export function zonedDateTimeToUtc(dateKey: string, minutes: number, timeZone: SessionTimeZone): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match || !Number.isInteger(minutes) || minutes < 0 || minutes >= 1440) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let candidate = desired;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const parts = getZonedParts(candidate, timeZone);
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
    const difference = desired - represented;
    if (difference === 0) return candidate;
    candidate += difference;
  }
  return null;
}

export function localSessionStart(timestamp: number, timeZone: SessionTimeZone, boundaryMinutes = 17 * 60): number | null {
  const dateKey = zonedDateKey(timestamp, timeZone);
  const today = zonedDateTimeToUtc(dateKey, boundaryMinutes, timeZone);
  if (today === null) return null;
  if (timestamp >= today) return today;
  const previous = zonedDateTimeToUtc(addLocalDays(dateKey, -1), boundaryMinutes, timeZone);
  return previous;
}

export function candleClose(candle: Candle, timeframe: RuleTimeframe): number {
  return candle.time + ruleTimeframeMilliseconds(timeframe);
}

export function barIndicesInWindow(
  candles: Candle[],
  timeframe: RuleTimeframe,
  start: number,
  end: number,
  endIndex = candles.length - 1,
): number[] {
  const indices: number[] = [];
  for (let index = 0; index <= endIndex; index += 1) {
    const candle = candles[index];
    if (candle.time >= start && candleClose(candle, timeframe) <= end) indices.push(index);
  }
  return indices;
}

export function hasCalendarHoliday(
  calendar: EconomicCalendarEvent[],
  dateKey: string,
  timeZone: SessionTimeZone,
  countries: string[],
): boolean {
  return calendar.some((event) => {
    if (!countries.includes(event.countryCode) || !isHolidayEvent(event)) return false;
    // Date-only/tentative rows have placeholder clocks; their ISO calendar date
    // is safer than converting that placeholder into another local day.
    const eventDate = event.timeMode === 'exact'
      ? zonedDateKey(Date.parse(event.time), timeZone)
      : event.time.slice(0, 10);
    return eventDate === dateKey;
  });
}

export function rangeFromIndices(candles: Candle[], indices: number[]) {
  if (!indices.length) return null;
  const bars = indices.map((index) => candles[index]);
  return {
    high: Math.max(...bars.map((candle) => candle.high)),
    low: Math.min(...bars.map((candle) => candle.low)),
    close: bars[bars.length - 1].close,
    firstIndex: indices[0],
    lastIndex: indices[indices.length - 1],
  };
}
