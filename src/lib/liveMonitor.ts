import type { Candle, MarketQuote } from '../types';
import { mergeCalendarObservations, type EconomicCalendarEvent, type ObservedEconomicEvent } from './economicCalendar';
import {
  evaluateLiveRule,
  getLiveRuleVariants,
  mergeLiveCandles,
  nextLiveCandleIndices,
  type LiveDataContext,
  type LiveDetection,
  type LiveRuleVariant,
  type LiveSeriesState,
} from './liveRuleEngine';
import { RULE_CATALOG, getSynchronizedRuleRequirement, ruleTimeframeMilliseconds, type RuleTimeframe } from './ruleCatalog';
import { PUBLIC_CALENDAR_RULE_IDS } from './publicRuleEngine';

export type LiveQuoteStatus = 'connecting' | 'live' | 'closed' | 'stale' | 'error';

export interface LiveQuoteState {
  status: LiveQuoteStatus;
  quote: MarketQuote | null;
  updatedAt: number | null;
  error: string | null;
}

export interface LiveMonitorSnapshot {
  context: LiveDataContext;
  quote: LiveQuoteState;
  revision: number;
}

const processedKey = (detection: LiveDetection) => `${detection.ruleId}:${detection.timeframe}:${detection.candleTime}`;
const REEVALUATION_CLOSE_LIMIT = 500;

function sameCandles(previous: Candle[], incoming: Candle[]): boolean {
  return previous.length === incoming.length && previous.every((candle, index) => {
    const other = incoming[index];
    return candle.time === other.time
      && candle.open === other.open
      && candle.high === other.high
      && candle.low === other.low
      && candle.close === other.close
      && candle.volume === other.volume
      && candle.backfilled === other.backfilled;
  });
}

function sameCalendar(previous: ObservedEconomicEvent[], incoming: ObservedEconomicEvent[]): boolean {
  return JSON.stringify(previous) === JSON.stringify(incoming);
}

/** Stateful closed-candle monitor. It never generates or substitutes market data. */
export class LiveMonitor {
  private context: LiveDataContext;
  private quote: LiveQuoteState = { status: 'connecting', quote: null, updatedAt: null, error: null };
  private readonly baselines = new Map<RuleTimeframe, number>();
  private readonly alertEligible = new Map<RuleTimeframe, Set<number>>();
  private readonly processed = new Set<string>();
  private calendarRevision = 0;
  private readonly lastCalendarRevision = new Map<RuleTimeframe, number>();
  private revision = 0;

  constructor(now = Date.now()) {
    this.context = {
      series: {},
      calendar: [],
      calendarStatus: 'idle',
      calendarError: null,
      running: true,
      now,
    };
  }

  setRunning(running: boolean, now = Date.now()): void {
    this.context = { ...this.context, running, now };
    this.revision += 1;
  }

  getSnapshot(): LiveMonitorSnapshot {
    return {
      context: { ...this.context, series: { ...this.context.series } },
      quote: { ...this.quote },
      revision: this.revision,
    };
  }

  getVariants(): LiveRuleVariant[] {
    return getLiveRuleVariants(this.context);
  }

  applyHistorySuccess(timeframe: RuleTimeframe, incoming: Candle[], now = Date.now()): LiveDetection[] {
    const interval = ruleTimeframeMilliseconds(timeframe);
    const invalid = incoming.find((candle) => !Number.isFinite(candle.time) || candle.time % interval !== 0 || candle.time + interval > now);
    if (invalid) {
      const close = Number.isFinite(invalid.time) ? new Date(invalid.time + interval).toISOString() : 'invalid';
      return this.applyHistoryFailure(timeframe, `Rejected ${timeframe} candle at ${Number.isFinite(invalid.time) ? new Date(invalid.time).toISOString() : 'invalid time'}: close ${close} is not an aligned candle already closed at ${new Date(now).toISOString()}.`, now);
    }

    const previous = this.context.series[timeframe];
    const candles = mergeLiveCandles(previous?.candles ?? [], incoming);
    if (!candles.length) return this.applyHistoryFailure(timeframe, 'Biquote returned no closed candles.', now);
    const changed = !previous || previous.status !== 'ready' || !sameCandles(previous.candles, candles);
    const state: LiveSeriesState = { timeframe, candles, status: 'ready', error: null, updatedAt: now };
    this.context = { ...this.context, series: { ...this.context.series, [timeframe]: state }, now };
    this.revision += 1;
    this.pruneEligible(timeframe, candles);
    if (!changed) return [];
    const detections = this.processTimeframe(timeframe);
    detections.push(...this.reevaluateSynchronizedDependents(timeframe));
    return this.unique(detections);
  }

  applyHistoryFailure(timeframe: RuleTimeframe, error: string, now = Date.now()): LiveDetection[] {
    const previous = this.context.series[timeframe];
    const state: LiveSeriesState = {
      timeframe,
      candles: previous?.candles ?? [],
      status: previous?.candles.length ? 'stale' : 'error',
      error,
      updatedAt: previous?.updatedAt ?? null,
    };
    this.context = { ...this.context, series: { ...this.context.series, [timeframe]: state }, now };
    this.revision += 1;
    return [];
  }

  applyQuoteSuccess(status: 'live' | 'closed' | 'stale', quote: MarketQuote, now = Date.now()): LiveDetection[] {
    this.quote = { status, quote, updatedAt: now, error: null };
    this.context = { ...this.context, now };
    this.revision += 1;
    if (status !== 'live') return [];
    const detections = this.processAllPending();
    detections.push(...this.processCalendarUpdates());
    return this.unique(detections);
  }

  applyQuoteFailure(error: string, now = Date.now()): void {
    this.quote = {
      status: this.quote.quote ? 'stale' : 'error',
      quote: this.quote.quote,
      updatedAt: this.quote.updatedAt,
      error,
    };
    this.context = { ...this.context, now };
    this.revision += 1;
  }

  applyCalendarSuccess(incoming: EconomicCalendarEvent[], now = Date.now(), completeWindow = true): LiveDetection[] {
    if (!incoming.length) {
      this.applyCalendarFailure('The public calendar response was empty; calendar-dependent alerts are blocked rather than assuming no releases or holidays.', now);
      return [];
    }
    const previous = this.context.calendar;
    const calendar = mergeCalendarObservations(previous, incoming, now, completeWindow);
    const changed = this.context.calendarStatus !== 'ready' || !sameCalendar(previous, calendar);
    this.context = { ...this.context, calendar, calendarStatus: 'ready', calendarError: null, now };
    if (changed) this.calendarRevision += 1;
    this.revision += 1;
    return this.unique(this.processCalendarUpdates());
  }

  applyCalendarFailure(error: string, now = Date.now()): void {
    this.context = { ...this.context, calendarStatus: 'error', calendarError: error, now };
    this.revision += 1;
  }

  private unique(detections: LiveDetection[]): LiveDetection[] {
    const result: LiveDetection[] = [];
    for (const detection of detections) {
      const key = processedKey(detection);
      if (this.processed.has(key)) continue;
      this.processed.add(key);
      result.push(detection);
    }
    return result;
  }

  private evaluateIndex(timeframe: RuleTimeframe, index: number, ruleIds?: ReadonlySet<number>): LiveDetection[] {
    const detections: LiveDetection[] = [];
    for (const rule of RULE_CATALOG) {
      if (!rule.timeframes.includes(timeframe) || ruleIds && !ruleIds.has(rule.id)) continue;
      const result = evaluateLiveRule(rule.id, timeframe, index, this.context);
      if (result.status === 'signal' && result.detection) detections.push(result.detection);
    }
    return detections;
  }

  private markEligible(timeframe: RuleTimeframe, candleTime: number): void {
    const eligible = this.alertEligible.get(timeframe) ?? new Set<number>();
    eligible.add(candleTime);
    this.alertEligible.set(timeframe, eligible);
  }

  private pruneEligible(timeframe: RuleTimeframe, candles: Candle[]): void {
    const eligible = this.alertEligible.get(timeframe);
    if (!eligible) return;
    const retained = new Set(candles.slice(-REEVALUATION_CLOSE_LIMIT).map((candle) => candle.time));
    for (const candleTime of eligible) {
      if (!retained.has(candleTime)) eligible.delete(candleTime);
    }
  }

  private processTimeframe(timeframe: RuleTimeframe): LiveDetection[] {
    const state = this.context.series[timeframe];
    if (!state?.candles.length) return [];
    const latestTime = state.candles[state.candles.length - 1].time;
    const baseline = this.baselines.get(timeframe);
    if (baseline === undefined) {
      // The first validated window is a baseline, not a batch of historical alerts.
      this.baselines.set(timeframe, latestTime);
      return [];
    }
    if (this.quote.status !== 'live' || latestTime <= baseline) return [];
    const indices = nextLiveCandleIndices(state.candles, baseline);
    const detections: LiveDetection[] = [];
    for (const index of indices) {
      const candleTime = state.candles[index].time;
      this.baselines.set(timeframe, candleTime);
      this.markEligible(timeframe, candleTime);
      detections.push(...this.evaluateIndex(timeframe, index));
      this.lastCalendarRevision.set(timeframe, this.calendarRevision);
    }
    return detections;
  }

  private processAllPending(): LiveDetection[] {
    const detections: LiveDetection[] = [];
    for (const timeframe of Object.keys(this.context.series) as RuleTimeframe[]) {
      detections.push(...this.processTimeframe(timeframe));
    }
    return detections;
  }

  private eligibleIndices(timeframe: RuleTimeframe): number[] {
    const state = this.context.series[timeframe];
    const eligible = this.alertEligible.get(timeframe);
    if (!state?.candles.length || !eligible?.size || this.quote.status !== 'live') return [];
    return state.candles.map((candle, index) => ({ candle, index }))
      .filter((item) => eligible.has(item.candle.time))
      .map((item) => item.index);
  }

  private processCalendarUpdates(): LiveDetection[] {
    if (this.quote.status !== 'live') return [];
    const detections: LiveDetection[] = [];
    for (const timeframe of Object.keys(this.context.series) as RuleTimeframe[]) {
      if (this.lastCalendarRevision.get(timeframe) === this.calendarRevision) continue;
      for (const index of this.eligibleIndices(timeframe)) {
        detections.push(...this.evaluateIndex(timeframe, index, PUBLIC_CALENDAR_RULE_IDS));
      }
      this.lastCalendarRevision.set(timeframe, this.calendarRevision);
    }
    return detections;
  }

  private reevaluateSynchronizedDependents(changedTimeframe: RuleTimeframe): LiveDetection[] {
    if (this.quote.status !== 'live') return [];
    const detections: LiveDetection[] = [];
    const dependents = new Map<RuleTimeframe, Set<number>>();
    for (const rule of RULE_CATALOG) {
      const requirement = getSynchronizedRuleRequirement(rule.id);
      if (requirement?.higherTimeframe !== changedTimeframe) continue;
      const ruleIds = dependents.get(requirement.baseTimeframe) ?? new Set<number>();
      ruleIds.add(rule.id);
      dependents.set(requirement.baseTimeframe, ruleIds);
    }
    for (const [timeframe, ruleIds] of dependents) {
      for (const index of this.eligibleIndices(timeframe)) {
        detections.push(...this.evaluateIndex(timeframe, index, ruleIds));
      }
    }
    return detections;
  }
}
