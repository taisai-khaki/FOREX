import type { Direction } from '../types';
import type { ObservedEconomicEvent } from './economicCalendar';
import {
  RULE_CATALOG,
  getRuleDefinition,
  getSynchronizedRuleRequirement,
  ruleTimeframeMilliseconds,
  type RuleDefinition,
  type RuleTimeframe,
} from './ruleCatalog';
import {
  CatalogEvaluator,
  RULE_MINIMUM_BARS,
  getRuleReadiness,
  hasCatalogEvaluator,
  type SynchronizedSeries,
} from './ruleEngine';
import {
  PUBLIC_MINIMUM_BARS,
  PUBLIC_CALENDAR_RULE_IDS,
  evaluatePublicRule,
  hasPublicSignalEvaluator,
} from './publicRuleEngine';

export type LiveSeriesStatus = 'connecting' | 'ready' | 'stale' | 'error';
export type LiveCalendarStatus = 'idle' | 'loading' | 'ready' | 'error';
export type LiveVariantStatus = 'ready' | 'approximation' | 'warming' | 'blocked';
export type LiveEvaluatorKind = 'catalog' | 'public-signal-only';

export interface LiveSeriesState {
  timeframe: RuleTimeframe;
  candles: import('../types').Candle[];
  status: LiveSeriesStatus;
  error: string | null;
  updatedAt: number | null;
}

export interface LiveDataContext {
  series: Partial<Record<RuleTimeframe, LiveSeriesState>>;
  calendar: ObservedEconomicEvent[];
  calendarStatus: LiveCalendarStatus;
  calendarError: string | null;
  running: boolean;
  now: number;
}

export interface LiveRuleVariant {
  key: string;
  ruleId: number;
  timeframe: RuleTimeframe;
  status: LiveVariantStatus;
  reason: string;
  evaluatorKind: LiveEvaluatorKind | null;
  approximation: boolean;
  minimumBars: number | null;
  availableBars: number;
}

export interface LiveDetection {
  id: string;
  ruleId: number;
  ruleName: string;
  timeframe: RuleTimeframe;
  direction: Direction;
  candleTime: number;
  candleCloseTime: number;
  timestamp: number;
  price: number;
  reasons: string[];
  approximation: boolean;
  evaluatorKind: LiveEvaluatorKind;
  stopLoss: number | null;
  takeProfit: number | null;
  triggerIndex: number | null;
}

export interface LiveRuleEvaluation {
  status: 'signal' | 'none' | 'insufficient' | 'blocked';
  detection?: LiveDetection;
  reason?: string;
}

export function liveVariantKey(ruleId: number, timeframe: RuleTimeframe): string {
  return `${ruleId}:${timeframe}`;
}

export function emptyLiveSeries(timeframe: RuleTimeframe): LiveSeriesState {
  return { timeframe, candles: [], status: 'connecting', error: null, updatedAt: null };
}

function synchronizedSeries(context: LiveDataContext, higherTimeframe: RuleTimeframe): SynchronizedSeries | null {
  const companion = context.series[higherTimeframe];
  if (!companion) return null;
  return {
    candles: companion.candles,
    timeframe: higherTimeframe,
    stale: companion.status === 'stale' || companion.status === 'error',
    label: 'Biquote public closed candles',
  };
}

function seriesFailure(state: LiveSeriesState | undefined, timeframe: RuleTimeframe, running: boolean): { status: LiveVariantStatus; reason: string } | null {
  if (state?.error) return { status: 'blocked', reason: state.error };
  if (state?.status === 'stale') return { status: 'blocked', reason: `${timeframe} data is stale; new live alerts are blocked until a validated refresh arrives.` };
  if (!state?.candles.length) {
    return { status: 'warming', reason: running ? `Waiting for validated closed ${timeframe} candles from Biquote.` : `Start the public monitor to load ${timeframe} history.` };
  }
  return null;
}

export function getLiveEvaluatorKind(ruleId: number): LiveEvaluatorKind | null {
  if (hasCatalogEvaluator(ruleId)) return 'catalog';
  if (hasPublicSignalEvaluator(ruleId)) return 'public-signal-only';
  return null;
}

export function getLiveVariantReadiness(
  rule: RuleDefinition,
  timeframe: RuleTimeframe,
  context: LiveDataContext,
): LiveRuleVariant {
  const state = context.series[timeframe];
  const availableBars = state?.candles.length ?? 0;
  const evaluatorKind = getLiveEvaluatorKind(rule.id);
  const base = {
    key: liveVariantKey(rule.id, timeframe),
    ruleId: rule.id,
    timeframe,
    evaluatorKind,
    approximation: evaluatorKind === 'public-signal-only' || rule.evaluation === 'approximation',
    minimumBars: null as number | null,
    availableBars,
  };
  if (!evaluatorKind) {
    return { ...base, status: 'blocked', reason: `No honest public-data live evaluator is enabled. ${rule.note}` };
  }
  if (timeframe === '2h') {
    return { ...base, status: 'blocked', reason: 'Biquote does not supply H2 candles. No H2 alert is fabricated or silently resampled.' };
  }
  const failure = seriesFailure(state, timeframe, context.running);
  if (failure) return { ...base, ...failure };

  if (evaluatorKind === 'catalog') {
    const synchronization = getSynchronizedRuleRequirement(rule.id);
    let companion: SynchronizedSeries | null = null;
    if (synchronization) {
      const companionState = context.series[synchronization.higherTimeframe];
      const companionFailure = seriesFailure(companionState, synchronization.higherTimeframe, context.running);
      if (companionFailure) return { ...base, ...companionFailure, reason: `Rule ${rule.id} companion: ${companionFailure.reason}` };
      companion = synchronizedSeries(context, synchronization.higherTimeframe);
      if ((companionState?.candles.length ?? 0) < synchronization.minimumHigherBars) {
        return {
          ...base,
          status: 'warming',
          reason: `Rule ${rule.id} needs ${synchronization.minimumHigherBars} closed ${synchronization.higherTimeframe} companion bars; ${companionState?.candles.length ?? 0} are available.`,
        };
      }
    }
    const minimumBars = RULE_MINIMUM_BARS[rule.id] ?? 60;
    if (availableBars < minimumBars) {
      return { ...base, minimumBars, status: 'warming', reason: `Need ${minimumBars} closed ${timeframe} candles; ${availableBars} are available.` };
    }
    const readiness = getRuleReadiness(rule, timeframe, availableBars, companion);
    if (readiness.status === 'blocked' || readiness.status === 'not-applicable') {
      return { ...base, minimumBars, status: readiness.reason.startsWith('Need at least') ? 'warming' : 'blocked', reason: readiness.reason };
    }
    return {
      ...base,
      minimumBars,
      status: readiness.status === 'approximation' ? 'approximation' : 'ready',
      reason: readiness.reason,
    };
  }

  const minimumBars = PUBLIC_MINIMUM_BARS[rule.id] ?? 60;
  if (availableBars < minimumBars) {
    return { ...base, minimumBars, status: 'warming', reason: `Need ${minimumBars} closed ${timeframe} candles for this public signal-only draft; ${availableBars} are available.` };
  }
  if (PUBLIC_CALENDAR_RULE_IDS.has(rule.id) && context.calendarStatus !== 'ready') {
    return {
      ...base,
      minimumBars,
      status: context.calendarStatus === 'error' ? 'blocked' : 'warming',
      reason: context.calendarError ?? 'Waiting for a validated public economic/holiday calendar.',
    };
  }
  return {
    ...base,
    minimumBars,
    status: 'approximation',
    reason: `${rule.note} Live signal-only draft; it does not enable paper entries or claim exact executable fills.`,
  };
}

export function getLiveRuleVariants(context: LiveDataContext): LiveRuleVariant[] {
  return RULE_CATALOG.flatMap((rule) => rule.timeframes.map((timeframe) => getLiveVariantReadiness(rule, timeframe, context)));
}

function detection(
  rule: RuleDefinition,
  timeframe: RuleTimeframe,
  candleTime: number,
  candleCloseTime: number,
  direction: Direction,
  timestamp: number,
  price: number,
  reasons: string[],
  approximation: boolean,
  evaluatorKind: LiveEvaluatorKind,
  stopLoss: number | null = null,
  takeProfit: number | null = null,
  triggerIndex: number | null = null,
): LiveDetection {
  return {
    id: `${rule.id}:${timeframe}:${candleTime}:${direction}`,
    ruleId: rule.id,
    ruleName: rule.name,
    timeframe,
    direction,
    candleTime,
    candleCloseTime,
    timestamp,
    price,
    reasons,
    approximation,
    evaluatorKind,
    stopLoss,
    takeProfit,
    triggerIndex,
  };
}

export function evaluateLiveRule(
  ruleId: number,
  timeframe: RuleTimeframe,
  index: number,
  context: LiveDataContext,
): LiveRuleEvaluation {
  const rule = getRuleDefinition(ruleId);
  const state = context.series[timeframe];
  if (!rule || !state) return { status: 'blocked', reason: `Rule ${ruleId} or its ${timeframe} series is unavailable.` };
  const readiness = getLiveVariantReadiness(rule, timeframe, context);
  if (readiness.status === 'blocked') return { status: 'blocked', reason: readiness.reason };
  if (readiness.status === 'warming') return { status: 'insufficient', reason: readiness.reason };
  if (index < 0 || index >= state.candles.length) return { status: 'insufficient', reason: 'The requested closed candle is outside retained history.' };
  const candles = state.candles.slice(0, index + 1);
  const candle = candles[candles.length - 1];
  const closeTime = candle.time + ruleTimeframeMilliseconds(timeframe);

  if (readiness.evaluatorKind === 'catalog') {
    const requirement = getSynchronizedRuleRequirement(ruleId);
    const companion = requirement ? synchronizedSeries(context, requirement.higherTimeframe) : null;
    const result = new CatalogEvaluator(candles, timeframe, companion).evaluate(ruleId, candles.length - 1);
    if (result.status !== 'signal' || !result.signal) return { status: result.status === 'not-applicable' ? 'blocked' : result.status, reason: result.reason };
    const signal = result.signal;
    return {
      status: 'signal',
      detection: detection(rule, timeframe, candle.time, closeTime, signal.direction, signal.timestamp, signal.entry, signal.reasons, signal.approximation, 'catalog', signal.stopLoss, signal.takeProfit, signal.triggerIndex),
    };
  }

  if (readiness.evaluatorKind === 'public-signal-only') {
    const result = evaluatePublicRule(ruleId, {
      candles,
      index: candles.length - 1,
      timeframe,
      calendar: context.calendar,
      calendarReady: context.calendarStatus === 'ready',
      now: context.now,
    });
    if (result.status !== 'signal' || !result.signal) return { status: result.status, reason: result.reason };
    const signal = result.signal;
    return {
      status: 'signal',
      detection: detection(rule, timeframe, candle.time, closeTime, signal.direction, signal.timestamp, signal.price, signal.reasons, signal.approximation, 'public-signal-only', signal.stopLoss ?? null, signal.takeProfit ?? null),
    };
  }
  return { status: 'blocked', reason: readiness.reason };
}

export function getPublicLiveEvaluatorCount(): number {
  return RULE_CATALOG.filter((rule) => getLiveEvaluatorKind(rule.id) !== null).length;
}

export function getPublicLiveBlockedRuleCount(): number {
  return RULE_CATALOG.length - getPublicLiveEvaluatorCount();
}

export function mergeLiveCandles(previous: import('../types').Candle[], incoming: import('../types').Candle[]) {
  return [...new Map([...previous, ...incoming].map((candle) => [candle.time, candle])).values()]
    .sort((a, b) => a.time - b.time);
}

export function nextLiveCandleIndices(candles: import('../types').Candle[], previousTime: number | undefined): number[] {
  if (previousTime === undefined) return [];
  return candles.map((candle, index) => ({ candle, index })).filter((item) => item.candle.time > previousTime).map((item) => item.index);
}
