export type EconomicTimeMode = 'exact' | 'date' | 'notime' | 'tentative' | string;

export interface EconomicCalendarEvent {
  id: string;
  eventId: string;
  time: string;
  period: string | null;
  countryCode: string;
  currency: string;
  name: string;
  importance: string;
  type: string;
  sector: string | null;
  unit: string | null;
  multiplier: string | null;
  digits: number | null;
  actual: number | null;
  forecast: number | null;
  previous: number | null;
  revisedPrevious: number | null;
  revision: number;
  timeMode: EconomicTimeMode;
  sourceUrl: string | null;
  source: string | null;
}

/**
 * Browser-observed calendar state. `preReleaseForecast` is populated only from
 * a response received before the scheduled release; a later forecast field is
 * never reinterpreted as a contemporaneous consensus snapshot.
 */
export interface ObservedEconomicEvent extends EconomicCalendarEvent {
  firstObservedAt: number;
  /** Frozen first non-null print used by first-release evaluators; `actual` may later revise. */
  firstActual: number | null;
  firstActualObservedAt: number | null;
  preReleaseForecast: number | null;
  preReleaseForecastObservedAt: number | null;
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Invalid ${label} received from Biquote.`);
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string, nullable = false): string | null {
  if (nullable && (value === null || value === undefined)) return null;
  if (typeof value !== 'string' || !value) throw new Error(`Invalid ${label} received from Biquote.`);
  return value;
}

function nullableNumber(value: unknown, label: string): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Invalid ${label} received from Biquote.`);
  return value;
}

export function parseBiquoteCalendar(payload: unknown): EconomicCalendarEvent[] {
  if (!Array.isArray(payload)) throw new Error('Invalid economic calendar received from Biquote.');
  return payload.map((value) => {
    const item = record(value, 'calendar event');
    const time = text(item.time, 'calendar time')!;
    if (!Number.isFinite(Date.parse(time))) throw new Error('Invalid calendar timestamp received from Biquote.');
    const digits = item.digits === null || item.digits === undefined ? null : nullableNumber(item.digits, 'calendar digits');
    const revision = item.revision === null || item.revision === undefined ? 0 : nullableNumber(item.revision, 'calendar revision');
    return {
      id: text(item.id, 'calendar id')!,
      eventId: text(item.eventId, 'calendar eventId')!,
      time,
      period: text(item.period, 'calendar period', true),
      countryCode: text(item.countryCode, 'calendar country')!,
      currency: text(item.currency, 'calendar currency')!,
      name: text(item.name, 'calendar name')!,
      importance: text(item.importance, 'calendar importance')!,
      type: text(item.type, 'calendar type')!,
      sector: text(item.sector, 'calendar sector', true),
      unit: text(item.unit, 'calendar unit', true),
      multiplier: text(item.multiplier, 'calendar multiplier', true),
      digits,
      actual: nullableNumber(item.actual, 'calendar actual'),
      forecast: nullableNumber(item.forecast, 'calendar forecast'),
      previous: nullableNumber(item.previous, 'calendar previous'),
      revisedPrevious: nullableNumber(item.revisedPrevious, 'calendar revised previous'),
      revision: revision ?? 0,
      timeMode: text(item.timeMode, 'calendar timeMode')!,
      sourceUrl: text(item.sourceUrl, 'calendar sourceUrl', true),
      source: text(item.source, 'calendar source', true),
    };
  });
}

/**
 * Merge rolling responses without losing the first timely actual or forecast snapshot.
 * A complete window also removes rows withdrawn upstream; partial merges retain history by default.
 */
export function mergeCalendarObservations(
  previous: ObservedEconomicEvent[],
  incoming: EconomicCalendarEvent[],
  observedAt: number,
  completeWindow = false,
): ObservedEconomicEvent[] {
  const incomingIds = new Set(incoming.map((event) => event.id));
  const retained = completeWindow ? previous.filter((event) => incomingIds.has(event.id)) : previous;
  const merged = new Map(retained.map((event) => [event.id, event]));
  for (const event of incoming) {
    const releaseTime = Date.parse(event.time);
    const prior = merged.get(event.id);
    const sameRelease = prior?.eventId === event.eventId && prior.time === event.time;
    if (!prior || !sameRelease) {
      const timelyForecast = event.actual === null && event.forecast !== null && observedAt < releaseTime;
      merged.set(event.id, {
        ...event,
        firstObservedAt: observedAt,
        firstActual: event.actual,
        firstActualObservedAt: event.actual === null ? null : observedAt,
        preReleaseForecast: timelyForecast ? event.forecast : null,
        preReleaseForecastObservedAt: timelyForecast ? observedAt : null,
      });
      continue;
    }

    const priorTimelyForecast = prior.actual === null
      && prior.forecast !== null
      && prior.firstObservedAt < releaseTime;
    const currentTimelyForecast = event.actual === null
      && event.forecast !== null
      && observedAt < releaseTime;
    const keepPriorForecast = prior.preReleaseForecast !== null;
    const usePriorField = keepPriorForecast || priorTimelyForecast;
    const useCurrentForecast = !usePriorField && currentTimelyForecast;
    const needsFirstActual = prior.firstActualObservedAt === null && event.actual !== null;
    merged.set(event.id, {
      ...event,
      firstObservedAt: prior.firstObservedAt,
      firstActual: needsFirstActual ? event.actual : prior.firstActual,
      firstActualObservedAt: needsFirstActual ? observedAt : prior.firstActualObservedAt,
      preReleaseForecast: keepPriorForecast
        ? prior.preReleaseForecast
        : usePriorField ? prior.forecast : useCurrentForecast ? event.forecast : null,
      preReleaseForecastObservedAt: keepPriorForecast
        ? prior.preReleaseForecastObservedAt
        : usePriorField ? prior.firstObservedAt : useCurrentForecast ? observedAt : null,
    });
  }
  return [...merged.values()].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}

export function isHolidayEvent(event: EconomicCalendarEvent): boolean {
  return event.type.toLowerCase() === 'holiday' || /holiday/i.test(event.name);
}
