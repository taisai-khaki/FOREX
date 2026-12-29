import type { Candle, Direction } from '../types';
import { getRuleDefinition, getSynchronizedRuleRequirement, ruleTimeframeMilliseconds, type RuleDefinition, type RuleTimeframe, type SynchronizedRuleRequirement } from './ruleCatalog';
import {
  alternatingSwings,
  atrSeries,
  bollinger,
  cci,
  crossAbove,
  crossBelow,
  directionalMovement,
  finite,
  ichimoku,
  macd,
  parabolicSar,
  rollingCloseHigh,
  rollingCloseLow,
  rollingHigh,
  rollingLow,
  rsiSeries,
  sma,
  stochastic,
  supertrend,
  type Swing,
} from './ruleIndicators';
import { ema } from './indicators';

export type RuleEvaluationStatus = 'signal' | 'none' | 'insufficient' | 'blocked' | 'not-applicable';
export type RuleExitKind = 'trend' | 'bar' | 'mean' | 'custom';

export interface CatalogSignal {
  ruleId: number;
  direction: Direction;
  timeframe: RuleTimeframe;
  timestamp: number;
  entryIndex: number;
  triggerIndex: number;
  entry: number;
  stopLoss: number;
  takeProfit: number | null;
  maxBars: number | null;
  exitKind: RuleExitKind;
  centerPrice: number | null;
  oppositeSignal: boolean;
  reasons: string[];
  approximation: boolean;
}

export interface RuleEvaluation {
  status: RuleEvaluationStatus;
  signal?: CatalogSignal;
  reason?: string;
}

export interface ExitPositionView {
  ruleId: number;
  direction: Direction;
  entryIndex: number;
  entry: number;
  stopLoss: number;
  takeProfit: number | null;
  maxBars: number | null;
  exitKind: RuleExitKind;
  centerPrice: number | null;
  oppositeSignal: boolean;
}

export interface SynchronizedSeries {
  candles: Candle[];
  timeframe: RuleTimeframe;
  stale?: boolean;
  label?: string;
}

interface RuleContext {
  candles: Candle[];
  index: number;
  timeframe: RuleTimeframe;
  cache: Map<string, unknown>;
  synchronized?: SynchronizedSeries | null;
}

type RuleEvaluator = (context: RuleContext, rule: RuleDefinition) => RuleEvaluation;

interface SignalOptions {
  entry?: number;
  stopPrice?: number;
  stopDistance?: number;
  targetPrice?: number | null;
  targetR?: number | null;
  maxBars?: number | null;
  exitKind?: RuleExitKind;
  centerPrice?: number | null;
  oppositeSignal?: boolean;
  triggerIndex?: number;
  reasons?: string[];
}

export interface RuleReadiness {
  status: 'ready' | 'approximation' | 'blocked' | 'not-applicable';
  reason: string;
}

const none = (reason = 'No setup on this closed candle.'): RuleEvaluation => ({ status: 'none', reason });
const insufficient = (reason: string): RuleEvaluation => ({ status: 'insufficient', reason });
const blocked = (reason: string): RuleEvaluation => ({ status: 'blocked', reason });

function cached<T>(context: RuleContext, key: string, factory: () => T): T {
  if (!context.cache.has(key)) context.cache.set(key, factory());
  return context.cache.get(key) as T;
}

function closes(context: RuleContext): number[] {
  return cached(context, 'closes', () => context.candles.map((candle) => candle.close));
}

function atrValues(context: RuleContext, period = 14): number[] {
  return cached(context, `atr-${period}`, () => atrSeries(context.candles, period));
}

function atrAt(context: RuleContext, index = context.index, period = 14): number {
  return atrValues(context, period)[index] ?? Number.NaN;
}

function emaValues(context: RuleContext, period: number): number[] {
  return cached(context, `ema-${period}`, () => ema(closes(context), period));
}

function smaValues(context: RuleContext, period: number): number[] {
  return cached(context, `sma-${period}`, () => sma(closes(context), period));
}

function rsiValues(context: RuleContext, period = 14): number[] {
  return cached(context, `rsi-${period}`, () => rsiSeries(context.candles, period));
}

function cciValues(context: RuleContext, period = 20): number[] {
  return cached(context, `cci-${period}`, () => cci(context.candles, period));
}

function macdValues(context: RuleContext) {
  return cached(context, 'macd', () => macd(context.candles));
}

function bands(context: RuleContext, period = 20, multiplier = 2) {
  return cached(context, `bb-${period}-${multiplier}`, () => bollinger(context.candles, period, multiplier));
}

function stochasticValues(context: RuleContext) {
  return cached(context, 'stochastic', () => stochastic(context.candles));
}

function adxValues(context: RuleContext) {
  return cached(context, 'adx', () => directionalMovement(context.candles));
}

function requireBars(context: RuleContext, count: number): RuleEvaluation | null {
  return context.index + 1 < count ? insufficient(`Need at least ${count} closed candles; ${context.index + 1} are available.`) : null;
}

/**
 * Return the newest higher-timeframe bar that was complete at the base bar's
 * close and is still less than one higher-timeframe interval old. Unsorted or
 * overlapping input is rejected rather than silently aligned.
 */
export function findCompletedHigherTimeframeBar(
  baseCandles: Candle[],
  baseTimeframe: RuleTimeframe,
  baseIndex: number,
  higherCandles: Candle[],
  higherTimeframe: RuleTimeframe,
): number {
  const base = baseCandles[baseIndex];
  if (!base || !higherCandles.length) return -1;
  const baseClose = base.time + ruleTimeframeMilliseconds(baseTimeframe);
  const higherInterval = ruleTimeframeMilliseconds(higherTimeframe);
  let latest = -1;
  for (let index = 0; index < higherCandles.length; index += 1) {
    const candle = higherCandles[index];
    if (!Number.isFinite(candle.time) || index > 0 && candle.time <= higherCandles[index - 1].time) return -1;
    const closeTime = candle.time + higherInterval;
    if (closeTime <= baseClose) latest = index;
    else break;
  }
  if (latest < 0) return -1;
  const age = baseClose - (higherCandles[latest].time + higherInterval);
  return age >= 0 && age < higherInterval ? latest : -1;
}

function synchronizedSeriesError(context: RuleContext, requirement: SynchronizedRuleRequirement): string | null {
  const series = context.synchronized;
  if (!series) return `No synchronized completed ${requirement.higherTimeframe} series was supplied for Rule ${requirement.ruleId}.`;
  if (series.timeframe !== requirement.higherTimeframe) return `Rule ${requirement.ruleId} requires ${requirement.higherTimeframe} higher-timeframe data, not ${series.timeframe}.`;
  if (series.stale) return `The synchronized ${requirement.higherTimeframe} series is stale; Rule ${requirement.ruleId} cannot open or confirm a new position.`;
  if (series.candles.length < requirement.minimumHigherBars) return `Need at least ${requirement.minimumHigherBars} closed ${requirement.higherTimeframe} candles; ${series.candles.length} are available.`;
  return null;
}

function makeHigherContext(series: SynchronizedSeries, index: number, cache = new Map<string, unknown>()): RuleContext {
  return { candles: series.candles, index, timeframe: series.timeframe, cache, synchronized: null };
}

function makeSignal(context: RuleContext, rule: RuleDefinition, direction: Direction, options: SignalOptions = {}): RuleEvaluation {
  const candle = context.candles[context.index];
  if (!candle) return insufficient('No closed candle is available.');
  const sign = direction === 'BUY' ? 1 : -1;
  const entry = options.entry ?? candle.close;
  const averageTrueRange = atrAt(context);
  const stopDistance = options.stopDistance ?? (Number.isFinite(averageTrueRange) ? averageTrueRange * 1.5 : Number.NaN);
  const stopLoss = options.stopPrice ?? entry - sign * stopDistance;
  const actualStopDistance = Math.abs(entry - stopLoss);
  const targetPrice = options.targetPrice !== undefined
    ? options.targetPrice
    : options.targetR === null
      ? null
      : entry + sign * actualStopDistance * (options.targetR ?? 2);
  const validStop = finite(entry, stopLoss) && actualStopDistance > 0 && (direction === 'BUY' ? stopLoss < entry : stopLoss > entry);
  const validTarget = targetPrice === null || (finite(targetPrice) && (direction === 'BUY' ? targetPrice > entry : targetPrice < entry));
  if (!validStop || !validTarget) return none('Setup skipped because its risk reference or target is on the wrong side of the entry.');
  return {
    status: 'signal',
    signal: {
      ruleId: rule.id,
      direction,
      timeframe: context.timeframe,
      // Biquote/CSV timestamps identify the candle open; confirmation occurs at its close.
      timestamp: candle.time + ruleTimeframeMilliseconds(context.timeframe),
      entryIndex: context.index,
      triggerIndex: options.triggerIndex ?? context.index,
      entry,
      stopLoss,
      takeProfit: targetPrice,
      maxBars: options.maxBars === undefined ? 12 : options.maxBars,
      exitKind: options.exitKind ?? 'trend',
      centerPrice: options.centerPrice ?? null,
      oppositeSignal: options.oppositeSignal ?? false,
      reasons: options.reasons ?? [`Rule ${String(rule.id).padStart(2, '0')} passed on a closed ${context.timeframe} candle.`],
      approximation: rule.evaluation === 'approximation',
    },
  };
}

function trendSignal(context: RuleContext, rule: RuleDefinition, direction: Direction, options: SignalOptions = {}): RuleEvaluation {
  return makeSignal(context, rule, direction, {
    stopDistance: atrAt(context) * 1.5,
    targetR: 2,
    maxBars: 12,
    exitKind: 'trend',
    oppositeSignal: false,
    ...options,
  });
}

function barSignal(context: RuleContext, rule: RuleDefinition, direction: Direction, triggerIndex = context.index, options: SignalOptions = {}): RuleEvaluation {
  const trigger = context.candles[triggerIndex];
  const averageTrueRange = atrAt(context, triggerIndex);
  if (!trigger) return insufficient('The trigger bar is not available.');
  if (options.stopPrice === undefined && !Number.isFinite(averageTrueRange)) return insufficient('ATR is not warmed up for the trigger bar.');
  const stopPrice = options.stopPrice ?? (direction === 'BUY' ? trigger.low - averageTrueRange * 0.1 : trigger.high + averageTrueRange * 0.1);
  return makeSignal(context, rule, direction, {
    stopPrice,
    targetR: 1.5,
    maxBars: 8,
    exitKind: 'bar',
    oppositeSignal: false,
    triggerIndex,
    ...options,
  });
}

function meanSignal(context: RuleContext, rule: RuleDefinition, direction: Direction, centerPrice: number, options: SignalOptions = {}): RuleEvaluation {
  return makeSignal(context, rule, direction, {
    stopDistance: atrAt(context),
    targetPrice: centerPrice,
    centerPrice,
    maxBars: 8,
    exitKind: 'mean',
    oppositeSignal: false,
    ...options,
  });
}

function customSignal(context: RuleContext, rule: RuleDefinition, direction: Direction, options: SignalOptions): RuleEvaluation {
  return makeSignal(context, rule, direction, { exitKind: 'custom', oppositeSignal: false, ...options });
}

function latestSwings(context: RuleContext, kind: 'high' | 'low', lookback = 60, through = context.index): Swing[] {
  return alternatingSwings(context.candles, through, lookback).filter((swing) => swing.kind === kind);
}

function gridLevel(value: number, direction: Direction): number {
  return direction === 'BUY' ? Math.floor(value / 0.005) * 0.005 : Math.ceil(value / 0.005) * 0.005;
}

function crossesMultipleGridLevels(candle: Candle): boolean {
  return Math.floor(candle.high / 0.005) - Math.floor(candle.low / 0.005) > 1;
}

function body(candle: Candle): number {
  return Math.abs(candle.close - candle.open);
}

function isBullish(candle: Candle): boolean {
  return candle.close > candle.open;
}

function isBearish(candle: Candle): boolean {
  return candle.close < candle.open;
}

function lineValue(x1: number, y1: number, x2: number, y2: number, x: number): number {
  return x2 === x1 ? y1 : y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
}

function repeatedLevel(context: RuleContext, kind: 'high' | 'low'): { level: number; confirmedAt: number } | null {
  const swings = latestSwings(context, kind, 60, context.index - 1).filter((swing) => swing.confirmIndex < context.index);
  let best: { level: number; confirmedAt: number } | null = null;
  for (let i = 0; i < swings.length; i += 1) {
    for (let j = i + 1; j < swings.length; j += 1) {
      const first = swings[i];
      const second = swings[j];
      const tolerance = atrAt(context, second.confirmIndex) * 0.2;
      if (second.index - first.index < 5 || Math.abs(second.price - first.price) > tolerance) continue;
      if (context.index - second.confirmIndex > 15) continue;
      const level = kind === 'low' ? Math.min(first.price, second.price) : Math.max(first.price, second.price);
      if (!best || second.confirmIndex > best.confirmedAt) best = { level, confirmedAt: second.confirmIndex };
    }
  }
  return best;
}

function eval13(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 60); if (warm) return warm;
  const support = repeatedLevel(context, 'low');
  if (support) {
    for (let testIndex = support.confirmedAt + 1; testIndex <= context.index; testIndex += 1) {
      const test = context.candles[testIndex];
      if (test.low <= support.level && test.close > support.level) {
        return testIndex === context.index
          ? barSignal(context, rule, 'BUY', context.index, { reasons: ['The first new test of two confirmed lows closed back above frozen support.'] })
          : none('The first qualifying support test already occurred; wait for a new setup.');
      }
    }
  }
  const resistance = repeatedLevel(context, 'high');
  if (resistance) {
    for (let testIndex = resistance.confirmedAt + 1; testIndex <= context.index; testIndex += 1) {
      const test = context.candles[testIndex];
      if (test.high >= resistance.level && test.close < resistance.level) {
        return testIndex === context.index
          ? barSignal(context, rule, 'SELL', context.index, { reasons: ['The first new test of two confirmed highs closed back below frozen resistance.'] })
          : none('The first qualifying resistance test already occurred; wait for a new setup.');
      }
    }
  }
  return none();
}

function eval14(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 3); if (warm) return warm;
  const candle = context.candles[context.index];
  const previous = context.candles[context.index - 1];
  if (crossesMultipleGridLevels(candle) || crossesMultipleGridLevels(previous)) return none('Skip a bar crossing multiple round-number levels.');
  const buyLevel = gridLevel(previous.close, 'BUY');
  if (previous.close > buyLevel && candle.low < buyLevel && candle.close > buyLevel) {
    return barSignal(context, rule, 'BUY', context.index, { reasons: [`Price rejected the ${buyLevel.toFixed(4)} round-number level and closed above it.`] });
  }
  const sellLevel = gridLevel(previous.close, 'SELL');
  if (previous.close < sellLevel && candle.high > sellLevel && candle.close < sellLevel) {
    return barSignal(context, rule, 'SELL', context.index, { reasons: [`Price rejected the ${sellLevel.toFixed(4)} round-number level and closed below it.`] });
  }
  return none();
}

function eval15(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 16); if (warm) return warm;
  const candle = context.candles[context.index];
  const previous = context.candles[context.index - 1];
  if (crossesMultipleGridLevels(candle) || crossesMultipleGridLevels(previous)) return none('Skip a bar crossing multiple round-number levels.');
  const averageTrueRange = atrAt(context);
  const buyLevel = gridLevel(previous.close, 'BUY');
  if (previous.open <= buyLevel && previous.close > buyLevel && candle.close >= buyLevel + averageTrueRange * 0.25) {
    return trendSignal(context, rule, 'BUY', { reasons: ['Price crossed a round-number level and held at least 0.25 ATR above it.'] });
  }
  const sellLevel = gridLevel(previous.close, 'SELL');
  if (previous.open >= sellLevel && previous.close < sellLevel && candle.close <= sellLevel - averageTrueRange * 0.25) {
    return trendSignal(context, rule, 'SELL', { reasons: ['Price crossed a round-number level and held at least 0.25 ATR below it.'] });
  }
  return none();
}

function eval19(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 51); if (warm) return warm;
  const fast = emaValues(context, 20);
  const slow = emaValues(context, 50);
  const i = context.index;
  if (crossAbove(fast[i], fast[i - 1], slow[i], slow[i - 1])) return trendSignal(context, rule, 'BUY', { oppositeSignal: true, reasons: ['EMA(20) crossed above EMA(50).'] });
  if (crossBelow(fast[i], fast[i - 1], slow[i], slow[i - 1])) return trendSignal(context, rule, 'SELL', { oppositeSignal: true, reasons: ['EMA(20) crossed below EMA(50).'] });
  return none();
}

function eval20(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 53); if (warm) return warm;
  const average = smaValues(context, 50);
  const values = closes(context);
  const i = context.index;
  if (crossAbove(values[i], values[i - 1], average[i], average[i - 1]) && average[i] > average[i - 3]) {
    return trendSignal(context, rule, 'BUY', { oppositeSignal: false, reasons: ['Price crossed above a rising SMA(50).'] });
  }
  if (crossBelow(values[i], values[i - 1], average[i], average[i - 1]) && average[i] < average[i - 3]) {
    return trendSignal(context, rule, 'SELL', { oppositeSignal: false, reasons: ['Price crossed below a falling SMA(50).'] });
  }
  return none();
}

function eval21(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 30); if (warm) return warm;
  const values = adxValues(context);
  const current = values[context.index];
  const previous = values[context.index - 1];
  if (current.adx <= 25) return none('ADX must exceed 25.');
  if (crossAbove(current.plusDI, previous.plusDI, current.minusDI, previous.minusDI)) return trendSignal(context, rule, 'BUY', { oppositeSignal: false, reasons: ['+DI crossed above −DI with ADX above 25.'] });
  if (crossBelow(current.plusDI, previous.plusDI, current.minusDI, previous.minusDI)) return trendSignal(context, rule, 'SELL', { oppositeSignal: false, reasons: ['+DI crossed below −DI with ADX above 25.'] });
  return none();
}

function eval22(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 12); if (warm) return warm;
  const values = cached(context, 'supertrend', () => supertrend(context.candles));
  const current = values[context.index];
  const previous = values[context.index - 1];
  if (current.direction === 1 && previous.direction === -1) return trendSignal(context, rule, 'BUY', { oppositeSignal: false, reasons: ['Supertrend flipped from down to up on a completed bar.'] });
  if (current.direction === -1 && previous.direction === 1) return trendSignal(context, rule, 'SELL', { oppositeSignal: false, reasons: ['Supertrend flipped from up to down on a completed bar.'] });
  return none();
}

function eval23(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 4); if (warm) return warm;
  const values = cached(context, 'sar', () => parabolicSar(context.candles));
  const current = values[context.index];
  const previous = values[context.index - 1];
  const candle = context.candles[context.index];
  const priorCandle = context.candles[context.index - 1];
  if (current.direction === 1 && previous.direction === -1 && current.sar < candle.low && previous.sar > priorCandle.high) {
    return trendSignal(context, rule, 'BUY', { oppositeSignal: false, reasons: ['Parabolic SAR switched below the current low.'] });
  }
  if (current.direction === -1 && previous.direction === 1 && current.sar > candle.high && previous.sar < priorCandle.low) {
    return trendSignal(context, rule, 'SELL', { oppositeSignal: false, reasons: ['Parabolic SAR switched above the current high.'] });
  }
  return none();
}

function eval24(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 52); if (warm) return warm;
  const values = cached(context, 'ichimoku', () => ichimoku(context.candles));
  const current = values[context.index];
  const previous = values[context.index - 1];
  const valuesClose = closes(context);
  const i = context.index;
  if (crossAbove(valuesClose[i], valuesClose[i - 1], current.cloudUpper, previous.cloudUpper) && current.conversion > current.base) {
    return trendSignal(context, rule, 'BUY', { oppositeSignal: false, reasons: ['Price closed above the current-bar cloud with conversion above base.'] });
  }
  if (crossBelow(valuesClose[i], valuesClose[i - 1], current.cloudLower, previous.cloudLower) && current.conversion < current.base) {
    return trendSignal(context, rule, 'SELL', { oppositeSignal: false, reasons: ['Price closed below the current-bar cloud with conversion below base.'] });
  }
  return none();
}

function eval26(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 35); if (warm) return warm;
  const values = macdValues(context);
  const current = values[context.index];
  const previous = values[context.index - 1];
  if (crossAbove(current.line, previous.line, current.signal, previous.signal) && current.line > 0) {
    return trendSignal(context, rule, 'BUY', { oppositeSignal: true, reasons: ['MACD crossed above its signal line while above zero.'] });
  }
  if (crossBelow(current.line, previous.line, current.signal, previous.signal) && current.line < 0) {
    return trendSignal(context, rule, 'SELL', { oppositeSignal: true, reasons: ['MACD crossed below its signal line while below zero.'] });
  }
  return none();
}

function rocValues(context: RuleContext): number[] {
  return cached(context, 'roc20', () => closes(context).map((close, index) => index >= 20 ? 100 * close / closes(context)[index - 20] - 100 : Number.NaN));
}

function eval27(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 22); if (warm) return warm;
  const values = rocValues(context);
  const current = values[context.index];
  const previous = values[context.index - 1];
  if (crossAbove(current, previous, 0, 0)) return trendSignal(context, rule, 'BUY', { oppositeSignal: false, reasons: ['Twenty-bar rate of change crossed above zero.'] });
  if (crossBelow(current, previous, 0, 0)) return trendSignal(context, rule, 'SELL', { oppositeSignal: false, reasons: ['Twenty-bar rate of change crossed below zero.'] });
  return none();
}

function eval28(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 155); if (warm) return warm;
  const fastAverage = smaValues(context, 20);
  const slowAverage = smaValues(context, 150);
  const stochasticValuesLocal = stochasticValues(context);
  const macdLocal = macdValues(context);
  const i = context.index;
  const histogramCrossUp = crossAbove(macdLocal[i].histogram, macdLocal[i - 1].histogram, 0, 0);
  const histogramCrossDown = crossBelow(macdLocal[i].histogram, macdLocal[i - 1].histogram, 0, 0);
  const armedWithinSixBars = (direction: Direction): boolean => {
    for (let setupIndex = Math.max(1, i - 6); setupIndex < i; setupIndex += 1) {
      const stochasticPoint = stochasticValuesLocal[setupIndex];
      const armed = direction === 'BUY'
        ? stochasticPoint.k < 20 && fastAverage[setupIndex] > slowAverage[setupIndex]
        : stochasticPoint.k > 80 && fastAverage[setupIndex] < slowAverage[setupIndex];
      if (!armed) continue;
      let cancelled = false;
      for (let barIndex = setupIndex + 1; barIndex <= i; barIndex += 1) {
        if (direction === 'BUY' ? fastAverage[barIndex] <= slowAverage[barIndex] : fastAverage[barIndex] >= slowAverage[barIndex]) {
          cancelled = true;
          break;
        }
      }
      if (!cancelled) return true;
    }
    return false;
  };
  if (histogramCrossUp && armedWithinSixBars('BUY')) {
    return trendSignal(context, rule, 'BUY', { reasons: ['An oversold setup armed within six bars, the moving averages stayed bullish, and MACD histogram crossed up.'] });
  }
  if (histogramCrossDown && armedWithinSixBars('SELL')) {
    return trendSignal(context, rule, 'SELL', { reasons: ['An overbought setup armed within six bars, the moving averages stayed bearish, and MACD histogram crossed down.'] });
  }
  return none();
}

function rule29HigherDirection(context: RuleContext, baseIndex: number, cache: Map<string, unknown>): { direction: Direction; higherIndex: number } | null {
  const series = context.synchronized;
  if (!series) return null;
  const higherIndex = findCompletedHigherTimeframeBar(context.candles, context.timeframe, baseIndex, series.candles, series.timeframe);
  if (higherIndex < 0) return null;
  const higherContext = makeHigherContext(series, higherIndex, cache);
  const values = cciValues(higherContext, 20);
  for (let index = higherIndex; index >= 0; index -= 1) {
    const value = values[index];
    if (finite(value) && Math.abs(value) > 100) return { direction: value > 0 ? 'BUY' : 'SELL', higherIndex: index };
  }
  return null;
}

function eval29(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 33); if (warm) return warm;
  const requirement = getSynchronizedRuleRequirement(29)!;
  const seriesError = synchronizedSeriesError(context, requirement);
  if (seriesError) return blocked(seriesError);
  const i = context.index;
  for (let index = Math.max(1, i - 12); index <= i; index += 1) {
    if (findCompletedHigherTimeframeBar(context.candles, context.timeframe, index, context.synchronized!.candles, requirement.higherTimeframe) < 0) {
      return blocked(`Synchronized completed H1 history does not cover the M5 setup window at ${new Date(context.candles[index].time).toISOString()}.`);
    }
  }

  const higherCache = new Map<string, unknown>();
  const currentHigher = rule29HigherDirection(context, i, higherCache);
  if (!currentHigher) return none('No completed H1 CCI(20) reading beyond +100 or −100 is available yet.');
  const direction = currentHigher.direction;
  const values = cciValues(context, 20);
  const crossed = direction === 'BUY'
    ? crossAbove(values[i], values[i - 1], 0, 0)
    : crossBelow(values[i], values[i - 1], 0, 0);
  if (!crossed) return none(`M5 CCI did not make the required zero cross for the completed H1 ${direction.toLowerCase()} direction.`);

  for (let triggerIndex = i - 1; triggerIndex >= Math.max(1, i - 12); triggerIndex -= 1) {
    const triggerValue = values[triggerIndex];
    const armed = direction === 'BUY' ? triggerValue < -100 : triggerValue > 100;
    if (!armed) continue;
    const triggerHigher = rule29HigherDirection(context, triggerIndex, higherCache);
    if (triggerHigher?.direction !== direction) continue;
    let cancelled = false;
    for (let index = triggerIndex + 1; index <= i; index += 1) {
      if (rule29HigherDirection(context, index, higherCache)?.direction !== direction) {
        return none('The completed H1 CCI direction changed before the M5 zero cross; the setup is cancelled.');
      }
      const intermediateCross = direction === 'BUY'
        ? crossAbove(values[index], values[index - 1], 0, 0)
        : crossBelow(values[index], values[index - 1], 0, 0);
      if (index < i && intermediateCross) {
        cancelled = true;
        break;
      }
    }
    if (cancelled) return none('The first M5 zero cross after the CCI pullback already occurred; no later cross is backdated.');
    return trendSignal(context, rule, direction, {
      oppositeSignal: true,
      triggerIndex,
      reasons: [`Completed H1 CCI set ${direction.toLowerCase()} direction at H1 index ${currentHigher.higherIndex}; M5 CCI pulled back at bar ${triggerIndex} and made its first zero cross within 12 bars.`],
    });
  }
  return none('No qualifying M5 CCI pullback occurred within the last 12 bars for the completed H1 direction.');
}

function rule30HigherDirection(context: RuleContext, baseIndex: number, cache: Map<string, unknown>): { direction: Direction; higherIndex: number } | null {
  const series = context.synchronized;
  if (!series) return null;
  const higherIndex = findCompletedHigherTimeframeBar(context.candles, context.timeframe, baseIndex, series.candles, series.timeframe);
  if (higherIndex < 0) return null;
  const higherContext = makeHigherContext(series, higherIndex, cache);
  const fast = emaValues(higherContext, 20)[higherIndex];
  const slow = emaValues(higherContext, 50)[higherIndex];
  if (!finite(fast, slow) || fast === slow) return null;
  return { direction: fast > slow ? 'BUY' : 'SELL', higherIndex };
}

function eval30(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 21); if (warm) return warm;
  const requirement = getSynchronizedRuleRequirement(30)!;
  const seriesError = synchronizedSeriesError(context, requirement);
  if (seriesError) return blocked(seriesError);
  const i = context.index;
  const touchIndex = i - 1;
  for (const index of [touchIndex, i]) {
    if (findCompletedHigherTimeframeBar(context.candles, context.timeframe, index, context.synchronized!.candles, requirement.higherTimeframe) < 0) {
      return blocked(`Synchronized completed H4 history does not cover the M15 touch/confirmation window at ${new Date(context.candles[index].time).toISOString()}.`);
    }
  }

  const higherCache = new Map<string, unknown>();
  const touchHigher = rule30HigherDirection(context, touchIndex, higherCache);
  const entryHigher = rule30HigherDirection(context, i, higherCache);
  if (!touchHigher || !entryHigher) return none('Completed H4 EMA(20)/EMA(50) direction is not available or is flat.');
  if (touchHigher.direction !== entryHigher.direction) return none('The completed H4 EMA direction changed between the M15 touch and confirmation.');

  const direction = entryHigher.direction;
  const averages = emaValues(context, 20);
  const touch = context.candles[touchIndex];
  const confirmation = context.candles[i];
  const touchAverage = averages[touchIndex];
  const touched = direction === 'BUY'
    ? touch.low <= touchAverage && touch.close > touchAverage && confirmation.close > touch.high
    : touch.high >= touchAverage && touch.close < touchAverage && confirmation.close < touch.low;
  if (!touched) return none(`The immediately preceding M15 bar did not complete the required ${direction.toLowerCase()} EMA(20) touch and confirmation.`);
  return barSignal(context, rule, direction, touchIndex, {
    oppositeSignal: true,
    reasons: [`Completed H4 EMA(20)/EMA(50) stayed ${direction.toLowerCase()} at H4 index ${entryHigher.higherIndex}; the next M15 close confirmed the EMA(20) touch.`],
  });
}

function keltnerValues(context: RuleContext, multiplier = 2) {
  return cached(context, `keltner-${multiplier}`, () => {
    const middle = emaValues(context, 20);
    const average = atrValues(context, 20);
    return context.candles.map((_, index) => ({
      middle: middle[index],
      upper: middle[index] + multiplier * average[index],
      lower: middle[index] - multiplier * average[index],
    }));
  });
}

function eval31(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 21); if (warm) return warm;
  const candle = context.candles[context.index];
  const high = rollingHigh(context.candles, 20, context.index - 1);
  const low = rollingLow(context.candles, 20, context.index - 1);
  if (candle.close > high) return trendSignal(context, rule, 'BUY', { reasons: ['Price closed above the prior 20-bar Donchian high.'] });
  if (candle.close < low) return trendSignal(context, rule, 'SELL', { reasons: ['Price closed below the prior 20-bar Donchian low.'] });
  return none();
}

function squeezeAt(context: RuleContext, index: number): boolean {
  const values = bands(context);
  const current = values[index]?.bandwidth;
  const prior = values.slice(Math.max(0, index - 120), index).map((point) => point.bandwidth).filter(Number.isFinite);
  if (!Number.isFinite(current) || prior.length < 120) return false;
  const sorted = [...prior].sort((a, b) => a - b);
  const threshold = sorted[Math.floor((sorted.length - 1) * 0.1)];
  return current <= threshold;
}

function eval32(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 140); if (warm) return warm;
  const values = bands(context);
  const i = context.index;
  for (let squeezeIndex = i - 1; squeezeIndex >= Math.max(0, i - 6); squeezeIndex -= 1) {
    if (!squeezeAt(context, squeezeIndex)) continue;
    for (let breakIndex = squeezeIndex + 1; breakIndex <= i; breakIndex += 1) {
      const candle = context.candles[breakIndex];
      const band = values[breakIndex];
      if (candle.close > band.upper) return breakIndex === i ? trendSignal(context, rule, 'BUY', { reasons: ['The first close above Bollinger bands followed a bottom-decile squeeze within six bars.'] }) : none('The post-squeeze breakout already occurred; wait for a new squeeze.');
      if (candle.close < band.lower) return breakIndex === i ? trendSignal(context, rule, 'SELL', { reasons: ['The first close below Bollinger bands followed a bottom-decile squeeze within six bars.'] }) : none('The post-squeeze breakdown already occurred; wait for a new squeeze.');
    }
    return none('The latest squeeze has not produced a closing break within its six-bar window.');
  }
  return none();
}

function eval33(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 22); if (warm) return warm;
  const values = keltnerValues(context, 2);
  const average = emaValues(context, 20);
  const prices = closes(context);
  const i = context.index;
  const current = values[i];
  const previous = values[i - 1];
  if (crossAbove(prices[i], prices[i - 1], current.upper, previous.upper) && average[i] > average[i - 1]) {
    return trendSignal(context, rule, 'BUY', { oppositeSignal: false, reasons: ['Price crossed above a rising EMA(20) Keltner channel.'] });
  }
  if (crossBelow(prices[i], prices[i - 1], current.lower, previous.lower) && average[i] < average[i - 1]) {
    return trendSignal(context, rule, 'SELL', { oppositeSignal: false, reasons: ['Price crossed below a falling EMA(20) Keltner channel.'] });
  }
  return none();
}

function eval34(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 25); if (warm) return warm;
  const bollingerValues = bands(context);
  const keltner = keltnerValues(context, 1.5);
  const i = context.index;
  const inside = (index: number) => bollingerValues[index].upper <= keltner[index].upper && bollingerValues[index].lower >= keltner[index].lower;
  if (![i - 3, i - 2, i - 1].every(inside)) return none('Bollinger bands were not contained for three prior bars.');
  const candle = context.candles[i];
  if (candle.close > keltner[i].upper && bollingerValues[i].upper > keltner[i].upper) {
    return trendSignal(context, rule, 'BUY', { reasons: ['Bollinger bands released above their Keltner containment.'] });
  }
  if (candle.close < keltner[i].lower && bollingerValues[i].lower < keltner[i].lower) {
    return trendSignal(context, rule, 'SELL', { reasons: ['Bollinger bands released below their Keltner containment.'] });
  }
  return none();
}

function eval35(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 10); if (warm) return warm;
  const i = context.index;
  for (let narrowIndex = i - 1; narrowIndex >= Math.max(6, i - 3); narrowIndex -= 1) {
    const narrow = context.candles[narrowIndex];
    const range = narrow.high - narrow.low;
    const prior = context.candles.slice(narrowIndex - 6, narrowIndex + 1);
    if (!prior.every((candle, index) => index === 6 || range < candle.high - candle.low)) continue;
    for (let breakIndex = narrowIndex + 1; breakIndex <= i; breakIndex += 1) {
      const candle = context.candles[breakIndex];
      if (candle.close > narrow.high) return breakIndex === i ? barSignal(context, rule, 'BUY', narrowIndex, { stopPrice: narrow.low, reasons: ['The first close above a frozen NR7 high triggered within three bars.'] }) : none('The NR7 range was already broken; wait for a new narrow bar.');
      if (candle.close < narrow.low) return breakIndex === i ? barSignal(context, rule, 'SELL', narrowIndex, { stopPrice: narrow.high, reasons: ['The first close below a frozen NR7 low triggered within three bars.'] }) : none('The NR7 range was already broken; wait for a new narrow bar.');
    }
    return none('The latest NR7 setup has not broken within its three-bar window.');
  }
  return none();
}

function eval36(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 18); if (warm) return warm;
  const i = context.index;
  const expansion = context.candles[i - 1];
  const candle = context.candles[i];
  const precedingAtr = atrAt(context, i - 2);
  const range = expansion.high - expansion.low;
  if (!(range > precedingAtr * 2) || range <= 0) return none();
  const bullishExpansion = expansion.close >= expansion.low + range * 0.8;
  const bearishExpansion = expansion.close <= expansion.low + range * 0.2;
  if (bullishExpansion && candle.close > expansion.high) return trendSignal(context, rule, 'BUY', { reasons: ['The next bar closed above a top-quintile ATR-expansion bar.'] });
  if (bearishExpansion && candle.close < expansion.low) return trendSignal(context, rule, 'SELL', { reasons: ['The next bar closed below a bottom-quintile ATR-expansion bar.'] });
  return none();
}

function eval37(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 30); if (warm) return warm;
  const values = bands(context);
  const current = values[context.index];
  const previous = values[context.index - 1];
  const candle = context.candles[context.index];
  const priorCandle = context.candles[context.index - 1];
  if (adxValues(context)[context.index].adx >= 20) return none('ADX must be below 20 for mean reversion.');
  if (priorCandle.close < previous.lower && candle.close > current.lower && candle.close < current.upper) {
    return meanSignal(context, rule, 'BUY', current.middle, { reasons: ['Price re-entered Bollinger bands from below with ADX below 20.'] });
  }
  if (priorCandle.close > previous.upper && candle.close < current.upper && candle.close > current.lower) {
    return meanSignal(context, rule, 'SELL', current.middle, { reasons: ['Price re-entered Bollinger bands from above with ADX below 20.'] });
  }
  return none();
}

function eval38(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 30); if (warm) return warm;
  const values = rsiValues(context);
  const current = values[context.index];
  const previous = values[context.index - 1];
  if (adxValues(context)[context.index].adx >= 20) return none('ADX must be below 20 at entry.');
  if (previous <= 30 && current > 30) return customSignal(context, rule, 'BUY', { stopDistance: atrAt(context), targetPrice: null, maxBars: 8, reasons: ['RSI(14) recovered above 30 with ADX below 20.'] });
  if (previous >= 70 && current < 70) return customSignal(context, rule, 'SELL', { stopDistance: atrAt(context), targetPrice: null, maxBars: 8, reasons: ['RSI(14) fell below 70 with ADX below 20.'] });
  return none();
}

function eval39(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 201); if (warm) return warm;
  const values = rsiValues(context, 2);
  const average = smaValues(context, 200);
  const current = values[context.index];
  const previous = values[context.index - 1];
  const close = closes(context)[context.index];
  if (previous >= 5 && current < 5 && close > average[context.index]) {
    return customSignal(context, rule, 'BUY', { stopDistance: atrAt(context), targetPrice: null, maxBars: 8, reasons: ['RSI(2) crossed below 5 above SMA(200).'] });
  }
  if (previous <= 95 && current > 95 && close < average[context.index]) {
    return customSignal(context, rule, 'SELL', { stopDistance: atrAt(context), targetPrice: null, maxBars: 8, reasons: ['RSI(2) crossed above 95 below SMA(200).'] });
  }
  return none();
}

function eval40(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 20); if (warm) return warm;
  const values = stochasticValues(context);
  const current = values[context.index];
  const previous = values[context.index - 1];
  if (previous.k <= previous.d && current.k > current.d && previous.k < 20 && previous.d < 20) {
    return customSignal(context, rule, 'BUY', { stopDistance: atrAt(context), targetPrice: null, maxBars: 8, reasons: ['Slow stochastic %K crossed above %D from below 20.'] });
  }
  if (previous.k >= previous.d && current.k < current.d && previous.k > 80 && previous.d > 80) {
    return customSignal(context, rule, 'SELL', { stopDistance: atrAt(context), targetPrice: null, maxBars: 8, reasons: ['Slow stochastic %K crossed below %D from above 80.'] });
  }
  return none();
}

function eval41(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 35); if (warm) return warm;
  const relativeStrength = rsiValues(context);
  const lows = latestSwings(context, 'low', 30);
  const latestLow = lows[lows.length - 1];
  const priorLow = lows[lows.length - 2];
  if (latestLow && priorLow && latestLow.confirmIndex === context.index && latestLow.price < priorLow.price && relativeStrength[latestLow.index] > relativeStrength[priorLow.index]) {
    return barSignal(context, rule, 'BUY', context.index, { reasons: ['A confirmed lower low formed with higher RSI(14).'] });
  }
  const highs = latestSwings(context, 'high', 30);
  const latestHigh = highs[highs.length - 1];
  const priorHigh = highs[highs.length - 2];
  if (latestHigh && priorHigh && latestHigh.confirmIndex === context.index && latestHigh.price > priorHigh.price && relativeStrength[latestHigh.index] < relativeStrength[priorHigh.index]) {
    return barSignal(context, rule, 'SELL', context.index, { reasons: ['A confirmed higher high formed with lower RSI(14).'] });
  }
  return none();
}

function standardDeviationValues(context: RuleContext, period = 50): number[] {
  return cached(context, `sd-${period}`, () => {
    const values = closes(context);
    const average = smaValues(context, period);
    return values.map((_, index) => {
      if (index < period - 1 || !Number.isFinite(average[index])) return Number.NaN;
      const window = values.slice(index - period + 1, index + 1);
      return Math.sqrt(window.reduce((sum, value) => sum + (value - average[index]) ** 2, 0) / period);
    });
  });
}

function eval42(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 51); if (warm) return warm;
  const values = closes(context);
  const average = smaValues(context, 50);
  const deviation = standardDeviationValues(context, 50);
  const i = context.index;
  if (deviation[i] === 0 || deviation[i - 1] === 0) return none('Zero rolling deviation is skipped.');
  const z = (values[i] - average[i]) / deviation[i];
  const previousZ = (values[i - 1] - average[i - 1]) / deviation[i - 1];
  if (previousZ <= -2 && z > -2) return meanSignal(context, rule, 'BUY', average[i], { reasons: ['Price returned above a −2 rolling z-score.'] });
  if (previousZ >= 2 && z < 2) return meanSignal(context, rule, 'SELL', average[i], { reasons: ['Price returned below a +2 rolling z-score.'] });
  return none();
}

function eval43(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 12); if (warm) return warm;
  const i = context.index;
  const candle = context.candles[i];
  const previous = context.candles[i - 1];
  if (isBullish(candle) && isBearish(previous) && candle.open <= previous.close && candle.close >= previous.open && body(candle) > body(previous) && previous.close <= rollingCloseLow(context.candles, 10, i - 1)) {
    return barSignal(context, rule, 'BUY', i, { reasons: ['A larger bullish body engulfed the prior bearish body after a 10-bar closing low.'] });
  }
  if (isBearish(candle) && isBullish(previous) && candle.open >= previous.close && candle.close <= previous.open && body(candle) > body(previous) && previous.close >= rollingCloseHigh(context.candles, 10, i - 1)) {
    return barSignal(context, rule, 'SELL', i, { reasons: ['A larger bearish body engulfed the prior bullish body after a 10-bar closing high.'] });
  }
  return none();
}

function eval44(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 12); if (warm) return warm;
  const i = context.index;
  const candle = context.candles[i];
  const range = candle.high - candle.low;
  const candleBody = body(candle);
  if (range <= 0 || candleBody <= 0) return none('Zero-range and zero-body bars are ignored.');
  const lowerWick = Math.min(candle.open, candle.close) - candle.low;
  const upperWick = candle.high - Math.max(candle.open, candle.close);
  if (candle.low < rollingLow(context.candles, 10, i - 1) && lowerWick >= candleBody * 2 && candle.close >= candle.low + range * 0.75) {
    return barSignal(context, rule, 'BUY', i, { reasons: ['A long lower wick formed at a new 10-bar low with a upper-quarter close.'] });
  }
  if (candle.high > rollingHigh(context.candles, 10, i - 1) && upperWick >= candleBody * 2 && candle.close <= candle.low + range * 0.25) {
    return barSignal(context, rule, 'SELL', i, { reasons: ['A long upper wick formed at a new 10-bar high with a lower-quarter close.'] });
  }
  return none();
}

function eval45(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 52); if (warm) return warm;
  const i = context.index;
  const fast = emaValues(context, 20);
  const slow = emaValues(context, 50);
  for (let insideIndex = i - 1; insideIndex >= Math.max(1, i - 3); insideIndex -= 1) {
    const mother = context.candles[insideIndex - 1];
    const inside = context.candles[insideIndex];
    if (inside.high === inside.low || !(inside.high < mother.high && inside.low > mother.low)) continue;
    for (let breakIndex = insideIndex + 1; breakIndex <= i; breakIndex += 1) {
      const item = context.candles[breakIndex];
      if (item.high === item.low) continue;
      if (fast[breakIndex] > slow[breakIndex] && item.close > mother.high) {
        return breakIndex === i ? barSignal(context, rule, 'BUY', insideIndex, { stopPrice: mother.low - atrAt(context, breakIndex) * 0.1, reasons: ['The first close above the mother high followed an inside bar in an EMA uptrend.'] }) : none('The inside-bar mother range was already broken.');
      }
      if (fast[breakIndex] < slow[breakIndex] && item.close < mother.low) {
        return breakIndex === i ? barSignal(context, rule, 'SELL', insideIndex, { stopPrice: mother.high + atrAt(context, breakIndex) * 0.1, reasons: ['The first close below the mother low followed an inside bar in an EMA downtrend.'] }) : none('The inside-bar mother range was already broken.');
      }
    }
    return none('The latest inside-bar setup has not broken within three bars.');
  }
  return none();
}

function eval46(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 22); if (warm) return warm;
  const i = context.index;
  const candle = context.candles[i];
  const previous = context.candles[i - 1];
  if (!(candle.high > previous.high && candle.low < previous.low)) return none();
  if (candle.low < rollingLow(context.candles, 20, i - 1) && candle.close > previous.high) {
    return barSignal(context, rule, 'BUY', i, { reasons: ['An outside bar made a new 20-bar low and closed above the prior high.'] });
  }
  if (candle.high > rollingHigh(context.candles, 20, i - 1) && candle.close < previous.low) {
    return barSignal(context, rule, 'SELL', i, { reasons: ['An outside bar made a new 20-bar high and closed below the prior low.'] });
  }
  return none();
}

function eval47(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 18); if (warm) return warm;
  const i = context.index;
  const first = context.candles[i - 2];
  const second = context.candles[i - 1];
  const third = context.candles[i];
  if ([first, second, third].some((candle) => candle.high <= candle.low)) return none('Zero-range bars are ignored.');
  const priorAtr = atrAt(context, i - 3);
  const midpoint = (first.open + first.close) / 2;
  if (isBearish(first) && body(first) >= priorAtr && body(second) < body(first) / 3 && isBullish(third) && third.close > midpoint) {
    return barSignal(context, rule, 'BUY', i, { reasons: ['A bearish impulse, small-bodied pause, and bullish midpoint reclaims formed a three-bar star.'] });
  }
  if (isBullish(first) && body(first) >= priorAtr && body(second) < body(first) / 3 && isBearish(third) && third.close < midpoint) {
    return barSignal(context, rule, 'SELL', i, { reasons: ['A bullish impulse, small-bodied pause, and bearish midpoint rejection formed a three-bar star.'] });
  }
  return none();
}

function eval48(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 23); if (warm) return warm;
  const i = context.index;
  const doji = context.candles[i - 1];
  const candle = context.candles[i];
  const range = doji.high - doji.low;
  if (range <= 0 || candle.high <= candle.low || body(doji) > range * 0.1) return none();
  const averageTrueRange = atrAt(context, i - 1);
  if (doji.low < rollingLow(context.candles, 20, i - 2) && candle.close > doji.high) {
    return barSignal(context, rule, 'BUY', i - 1, { stopPrice: doji.low - averageTrueRange * 0.1, reasons: ['Price closed above a doji formed at a new 20-bar low.'] });
  }
  if (doji.high > rollingHigh(context.candles, 20, i - 2) && candle.close < doji.low) {
    return barSignal(context, rule, 'SELL', i - 1, { stopPrice: doji.high + averageTrueRange * 0.1, reasons: ['Price closed below a doji formed at a new 20-bar high.'] });
  }
  return none();
}

function doublePattern(context: RuleContext, kind: 'high' | 'low'): { level: number; confirmedAt: number } | null {
  const firstKind = latestSwings(context, kind, 60, context.index - 1);
  const betweenKind = latestSwings(context, kind === 'low' ? 'high' : 'low', 60, context.index - 1);
  let best: { level: number; confirmedAt: number } | null = null;
  for (let i = 0; i < firstKind.length; i += 1) {
    for (let j = i + 1; j < firstKind.length; j += 1) {
      const first = firstKind[i];
      const second = firstKind[j];
      const formationAtr = atrAt(context, second.confirmIndex);
      if (!Number.isFinite(formationAtr) || Math.abs(first.price - second.price) > formationAtr * 0.25) continue;
      const between = betweenKind.filter((swing) => swing.index > first.index && swing.index < second.index);
      if (between.length !== 1) continue;
      const middle = between[0];
      const confirmedAt = Math.max(first.confirmIndex, middle.confirmIndex, second.confirmIndex);
      if (context.index - confirmedAt > 6) continue;
      const separation = kind === 'low' ? middle.price - Math.max(first.price, second.price) : Math.min(first.price, second.price) - middle.price;
      if (separation < formationAtr) continue;
      if (!best || confirmedAt > best.confirmedAt) best = { level: middle.price, confirmedAt };
    }
  }
  return best;
}

function eval49(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 20); if (warm) return warm;
  const prices = closes(context);
  const i = context.index;
  const bottom = doublePattern(context, 'low');
  if (bottom) {
    for (let breakIndex = bottom.confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      if (prices[breakIndex] > bottom.level) {
        return breakIndex === i
          ? trendSignal(context, rule, 'BUY', { reasons: ['The first close above the high separating two confirmed similar lows completed a double bottom.'] })
          : none('The double-bottom closing break already occurred; wait for a new formation.');
      }
    }
  }
  const top = doublePattern(context, 'high');
  if (top) {
    for (let breakIndex = top.confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      if (prices[breakIndex] < top.level) {
        return breakIndex === i
          ? trendSignal(context, rule, 'SELL', { reasons: ['The first close below the low separating two confirmed similar highs completed a double top.'] })
          : none('The double-top closing break already occurred; wait for a new formation.');
      }
    }
  }
  return none();
}

function headAndShoulders(context: RuleContext, kind: 'high' | 'low'): { firstNeck: Swing; secondNeck: Swing; confirmedAt: number } | null {
  const pivots = latestSwings(context, kind, 60, context.index - 1);
  if (pivots.length < 3) return null;
  const [left, middle, right] = pivots.slice(-3);
  const formationAtr = atrAt(context, right.confirmIndex);
  const headDifference = kind === 'high'
    ? middle.price - Math.max(left.price, right.price)
    : Math.min(left.price, right.price) - middle.price;
  if (!Number.isFinite(formationAtr) || headDifference < formationAtr * 0.5 || Math.abs(left.price - right.price) > formationAtr * 0.5) return null;
  const between = latestSwings(context, kind === 'high' ? 'low' : 'high', 60, context.index - 1);
  const firstNeck = between.find((swing) => swing.index > left.index && swing.index < middle.index);
  const secondNeck = between.find((swing) => swing.index > middle.index && swing.index < right.index);
  if (!firstNeck || !secondNeck) return null;
  const confirmedAt = Math.max(firstNeck.confirmIndex, secondNeck.confirmIndex, right.confirmIndex);
  if (context.index - confirmedAt > 6) return null;
  return { firstNeck, secondNeck, confirmedAt };
}

function eval50(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 20); if (warm) return warm;
  const prices = closes(context);
  const i = context.index;
  const top = headAndShoulders(context, 'high');
  if (top) {
    for (let breakIndex = top.confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      const neckline = lineValue(top.firstNeck.index, top.firstNeck.price, top.secondNeck.index, top.secondNeck.price, breakIndex);
      if (prices[breakIndex] < neckline) {
        return breakIndex === i
          ? trendSignal(context, rule, 'SELL', { reasons: ['The first close below the extended neckline confirmed a head-and-shoulders top.'] })
          : none('The head-and-shoulders neckline break already occurred.');
      }
    }
  }
  const bottom = headAndShoulders(context, 'low');
  if (bottom) {
    for (let breakIndex = bottom.confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      const neckline = lineValue(bottom.firstNeck.index, bottom.firstNeck.price, bottom.secondNeck.index, bottom.secondNeck.price, breakIndex);
      if (prices[breakIndex] > neckline) {
        return breakIndex === i
          ? trendSignal(context, rule, 'BUY', { reasons: ['The first close above the extended neckline confirmed an inverse head-and-shoulders pattern.'] })
          : none('The inverse head-and-shoulders neckline break already occurred.');
      }
    }
  }
  return none();
}

function lastFourAlternating(context: RuleContext, includeCurrent = false): Swing[] {
  const through = includeCurrent ? context.index : context.index - 1;
  const pivots = alternatingSwings(context.candles, through, 60).filter((swing) => includeCurrent ? swing.confirmIndex <= context.index : swing.confirmIndex < context.index);
  const selected = pivots.slice(-4);
  if (selected.length < 4) return [];
  return selected.every((swing, index) => index === 0 || swing.kind !== selected[index - 1].kind) ? selected : [];
}

function eval51(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 20); if (warm) return warm;
  const pivots = lastFourAlternating(context);
  if (pivots.length < 4) return none();
  const highs = pivots.filter((swing) => swing.kind === 'high');
  const lows = pivots.filter((swing) => swing.kind === 'low');
  if (highs.length !== 2 || lows.length !== 2) return none();
  const i = context.index;
  const confirmedAt = Math.max(...pivots.map((swing) => swing.confirmIndex));
  if (i - confirmedAt > 6) return none('The six-bar triangle break window has expired.');
  const formationAtr = atrAt(context, confirmedAt);
  const prices = closes(context);
  if (Math.abs(highs[0].price - highs[1].price) <= formationAtr * 0.25 && lows[1].price - lows[0].price >= formationAtr * 0.5) {
    const level = Math.max(highs[0].price, highs[1].price);
    for (let breakIndex = confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      if (prices[breakIndex] > level) {
        return breakIndex === i
          ? trendSignal(context, rule, 'BUY', { reasons: ['The first close above both flat highs confirmed an ascending triangle.'] })
          : none('The ascending-triangle break already occurred.');
      }
    }
  }
  if (Math.abs(lows[0].price - lows[1].price) <= formationAtr * 0.25 && highs[0].price - highs[1].price >= formationAtr * 0.5) {
    const level = Math.min(lows[0].price, lows[1].price);
    for (let breakIndex = confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      if (prices[breakIndex] < level) {
        return breakIndex === i
          ? trendSignal(context, rule, 'SELL', { reasons: ['The first close below both flat lows confirmed a descending triangle.'] })
          : none('The descending-triangle break already occurred.');
      }
    }
  }
  return none();
}

function eval52(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 20); if (warm) return warm;
  const pivots = lastFourAlternating(context);
  if (pivots.length < 4) return none();
  const highs = pivots.filter((swing) => swing.kind === 'high');
  const lows = pivots.filter((swing) => swing.kind === 'low');
  if (highs.length !== 2 || lows.length !== 2 || !(highs[1].price < highs[0].price && lows[1].price > lows[0].price)) return none();
  const i = context.index;
  const confirmedAt = Math.max(...pivots.map((swing) => swing.confirmIndex));
  if (i - confirmedAt > 6) return none('The six-bar triangle break window has expired.');
  const prices = closes(context);
  for (let breakIndex = confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
    const upper = lineValue(highs[0].index, highs[0].price, highs[1].index, highs[1].price, breakIndex);
    const lower = lineValue(lows[0].index, lows[0].price, lows[1].index, lows[1].price, breakIndex);
    if (upper <= lower) return none('The triangle lines intersected before entry.');
    if (prices[breakIndex] > upper) {
      return breakIndex === i
        ? trendSignal(context, rule, 'BUY', { reasons: ['The first close above the descending upper line confirmed a symmetrical-triangle breakout.'] })
        : none('The symmetrical-triangle upside break already occurred.');
    }
    if (prices[breakIndex] < lower) {
      return breakIndex === i
        ? trendSignal(context, rule, 'SELL', { reasons: ['The first close below the rising lower line confirmed a symmetrical-triangle breakdown.'] })
        : none('The symmetrical-triangle downside break already occurred.');
    }
  }
  return none();
}

function eval53(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 12); if (warm) return warm;
  const i = context.index;
  const impulseStart = context.candles[i - 8];
  const impulseEnd = context.candles[i - 4];
  const pullback = context.candles.slice(i - 3, i);
  const candle = context.candles[i];
  const averageTrueRange = atrAt(context, i - 8);
  const gain = impulseEnd.close - impulseStart.close;
  if (gain > averageTrueRange * 2) {
    const drift = impulseEnd.close - pullback[pullback.length - 1].close;
    const lowestPullback = Math.min(...pullback.map((item) => item.low));
    if (drift >= 0 && drift < gain * 0.5 && lowestPullback >= impulseStart.close + gain * 0.5 && candle.close > Math.max(...pullback.map((item) => item.high))) {
      return barSignal(context, rule, 'BUY', i, { reasons: ['Price broke above a shallow three-bar pullback after a four-bar impulse.'] });
    }
  }
  const loss = impulseEnd.close - impulseStart.close;
  if (loss < -averageTrueRange * 2) {
    const drift = pullback[pullback.length - 1].close - impulseEnd.close;
    const highestPullback = Math.max(...pullback.map((item) => item.high));
    const magnitude = Math.abs(loss);
    if (drift >= 0 && drift < magnitude * 0.5 && highestPullback <= impulseStart.close - magnitude * 0.5 && candle.close < Math.min(...pullback.map((item) => item.low))) {
      return barSignal(context, rule, 'SELL', i, { reasons: ['Price broke below a shallow three-bar bounce after a four-bar decline.'] });
    }
  }
  return none();
}

function eval54(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 20); if (warm) return warm;
  const pivots = lastFourAlternating(context, true);
  if (pivots.length < 4) return none();
  const i = context.index;
  const averageTrueRange = atrAt(context);
  const evaluate = (expected: ('high' | 'low')[], direction: Direction): RuleEvaluation | null => {
    if (!pivots.every((swing, index) => swing.kind === expected[index])) return null;
    const [a, b, c, d] = pivots;
    if (d.confirmIndex !== i) return null;
    const ab = Math.abs(b.price - a.price);
    const bc = Math.abs(c.price - b.price);
    const cd = Math.abs(d.price - c.price);
    if (ab <= 0 || bc / ab < 0.5 || bc / ab > 0.786 || cd / ab < 0.9 || cd / ab > 1.1) return null;
    return barSignal(context, rule, direction, d.index, {
      stopPrice: direction === 'BUY' ? d.price - averageTrueRange * 0.1 : d.price + averageTrueRange * 0.1,
      reasons: ['Confirmed ABCD legs reached the example retracement and extension ratios.'],
    });
  };
  return evaluate(['high', 'low', 'high', 'low'], 'BUY') ?? evaluate(['low', 'high', 'low', 'high'], 'SELL') ?? none();
}

function eval55(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 20); if (warm) return warm;
  const highs = latestSwings(context, 'high', 60, context.index - 1);
  const lows = latestSwings(context, 'low', 60, context.index - 1);
  if (highs.length < 2 || lows.length < 2) return none();
  const latestHigh = highs[highs.length - 1];
  const priorHigh = highs[highs.length - 2];
  const latestLow = lows[lows.length - 1];
  const priorLow = lows[lows.length - 2];
  const prices = closes(context);
  const i = context.index;
  const confirmedAt = Math.max(latestHigh.confirmIndex, priorHigh.confirmIndex, latestLow.confirmIndex, priorLow.confirmIndex);
  if (latestHigh.price > priorHigh.price && latestLow.price > priorLow.price) {
    for (let breakIndex = confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      if (prices[breakIndex] > latestHigh.price) {
        return breakIndex === i
          ? trendSignal(context, rule, 'BUY', { reasons: ['Rising confirmed highs and lows preceded the first close above the frozen latest high.'] })
          : none('This structure high was already broken; wait for a new level.');
      }
    }
  }
  if (latestHigh.price < priorHigh.price && latestLow.price < priorLow.price) {
    for (let breakIndex = confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      if (prices[breakIndex] < latestLow.price) {
        return breakIndex === i
          ? trendSignal(context, rule, 'SELL', { reasons: ['Falling confirmed highs and lows preceded the first close below the frozen latest low.'] })
          : none('This structure low was already broken; wait for a new level.');
      }
    }
  }
  return none();
}

function eval56(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 20); if (warm) return warm;
  const highs = latestSwings(context, 'high', 60, context.index - 1);
  const lows = latestSwings(context, 'low', 60, context.index - 1);
  if (highs.length < 2 || lows.length < 2) return none();
  const latestHigh = highs[highs.length - 1];
  const priorHigh = highs[highs.length - 2];
  const latestLow = lows[lows.length - 1];
  const priorLow = lows[lows.length - 2];
  const prices = closes(context);
  const i = context.index;
  const confirmedAt = Math.max(latestHigh.confirmIndex, priorHigh.confirmIndex, latestLow.confirmIndex, priorLow.confirmIndex);
  if (latestHigh.price < priorHigh.price && latestLow.price < priorLow.price) {
    for (let breakIndex = confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      if (crossAbove(prices[breakIndex], prices[breakIndex - 1], latestHigh.price, latestHigh.price)) {
        return breakIndex === i
          ? barSignal(context, rule, 'BUY', i, { reasons: ['The first close crossing above the last high followed two falling highs and lows.'] })
          : none('The change-of-character cross already occurred; wait for a new structure.');
      }
    }
  }
  if (latestHigh.price > priorHigh.price && latestLow.price > priorLow.price) {
    for (let breakIndex = confirmedAt + 1; breakIndex <= i; breakIndex += 1) {
      if (crossBelow(prices[breakIndex], prices[breakIndex - 1], latestLow.price, latestLow.price)) {
        return breakIndex === i
          ? barSignal(context, rule, 'SELL', i, { reasons: ['The first close crossing below the last low followed two rising highs and lows.'] })
          : none('The change-of-character cross already occurred; wait for a new structure.');
      }
    }
  }
  return none();
}

function eval57(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 22); if (warm) return warm;
  const i = context.index;
  const candle = context.candles[i];
  const high = rollingHigh(context.candles, 20, i - 1);
  const low = rollingLow(context.candles, 20, i - 1);
  const averageTrueRange = atrAt(context);
  if (candle.low < low && candle.high > high) return none('A bar taking both extremes is ignored.');
  if (candle.low <= low - averageTrueRange * 0.1 && candle.close > low && candle.close < high) {
    return barSignal(context, rule, 'BUY', i, { reasons: ['Price swept below the prior 20-bar low and closed back inside the range.'] });
  }
  if (candle.high >= high + averageTrueRange * 0.1 && candle.close < high && candle.close > low) {
    return barSignal(context, rule, 'SELL', i, { reasons: ['Price swept above the prior 20-bar high and closed back inside the range.'] });
  }
  return none();
}

function eval58(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 16); if (warm) return warm;
  const i = context.index;
  for (let cIndex = i - 1; cIndex >= Math.max(2, i - 10); cIndex -= 1) {
    let formationFound = false;
    const a = context.candles[cIndex - 2];
    const b = context.candles[cIndex - 1];
    const c = context.candles[cIndex];
    const averageTrueRange = atrAt(context, cIndex);
    if (c.low > a.high && isBullish(b)) {
      formationFound = true;
      for (let retest = cIndex + 1; retest <= i; retest += 1) {
        const candle = context.candles[retest];
        if (candle.low > c.low) continue;
        if (candle.close > c.low) return retest === i ? customSignal(context, rule, 'BUY', { stopPrice: a.high - averageTrueRange * 0.1, targetR: 1.5, maxBars: 8, reasons: ['Price retested a bullish fair value gap and closed back above it.'] }) : none('The first gap retest already occurred.');
        return none('The first gap touch failed to close back above the gap.');
      }
    }
    if (c.high < a.low && isBearish(b)) {
      formationFound = true;
      for (let retest = cIndex + 1; retest <= i; retest += 1) {
        const candle = context.candles[retest];
        if (candle.high < c.high) continue;
        if (candle.close < c.high) return retest === i ? customSignal(context, rule, 'SELL', { stopPrice: a.low + averageTrueRange * 0.1, targetR: 1.5, maxBars: 8, reasons: ['Price retested a bearish fair value gap and closed back below it.'] }) : none('The first gap retest already occurred.');
        return none('The first gap touch failed to close back below the gap.');
      }
    }
    if (formationFound) return none('The latest fair value gap has not had its first retest within ten bars.');
  }
  return none();
}

function eval59(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 28); if (warm) return warm;
  const i = context.index;
  for (let breakIndex = i - 1; breakIndex >= Math.max(6, i - 10); breakIndex -= 1) {
    const structureRule = getRuleDefinition(55);
    if (!structureRule) return blocked('Rule 55 is required to identify an order-block structure break.');
    const breakEvaluation = eval55({ ...context, index: breakIndex }, structureRule);
    const breakDirection = breakEvaluation.status === 'signal' ? breakEvaluation.signal?.direction : null;
    if (!breakDirection) continue;
    const bullishBreak = breakDirection === 'BUY';
    const bearishBreak = breakDirection === 'SELL';
    const preceding = context.candles.slice(Math.max(0, breakIndex - 5), breakIndex);
    const zone = bullishBreak ? [...preceding].reverse().find((candle) => isBearish(candle)) : [...preceding].reverse().find((candle) => isBullish(candle));
    if (!zone) continue;
    const zoneIndex = context.candles.indexOf(zone);
    const averageTrueRange = atrAt(context, zoneIndex);
    for (let retest = breakIndex + 1; retest <= i; retest += 1) {
      const candle = context.candles[retest];
      const touches = candle.low <= zone.high && candle.high >= zone.low;
      if (!touches) continue;
      if (bullishBreak && candle.close > zone.high) return retest === i ? customSignal(context, rule, 'BUY', { stopPrice: zone.low - averageTrueRange * 0.1, targetR: 1.5, maxBars: 8, reasons: ['Price retested a frozen bearish zone after a bullish structure break.'] }) : none('The first order-block retest already occurred.');
      if (bearishBreak && candle.close < zone.low) return retest === i ? customSignal(context, rule, 'SELL', { stopPrice: zone.high + averageTrueRange * 0.1, targetR: 1.5, maxBars: 8, reasons: ['Price retested a frozen bullish zone after a bearish structure break.'] }) : none('The first order-block retest already occurred.');
      return none('The first zone touch failed to close beyond the zone.');
    }
    return none('The latest order-block setup has not had its first retest within ten bars.');
  }
  return none();
}

function eval60(context: RuleContext, rule: RuleDefinition): RuleEvaluation {
  const warm = requireBars(context, 20); if (warm) return warm;
  const i = context.index;
  const pivots = alternatingSwings(context.candles, i - 1, 60);
  for (let pairIndex = pivots.length - 2; pairIndex >= 0; pairIndex -= 1) {
    const start = pivots[pairIndex];
    const end = pivots[pairIndex + 1];
    const formationAtr = atrAt(context, end.confirmIndex);
    const bullish = start.kind === 'low' && end.kind === 'high';
    const bearish = start.kind === 'high' && end.kind === 'low';
    if (!bullish && !bearish) continue;
    const swingSize = bullish ? end.price - start.price : start.price - end.price;
    if (!Number.isFinite(formationAtr) || swingSize < formationAtr * 2 || i - end.confirmIndex > 6) continue;
    const midpoint = (start.price + end.price) / 2;
    for (let testIndex = end.confirmIndex + 1; testIndex <= i; testIndex += 1) {
      const candle = context.candles[testIndex];
      if (bullish) {
        if (candle.low <= start.price) return none('The bullish swing start was breached; the midpoint setup is cancelled.');
        if (candle.low <= midpoint) {
          if (candle.close > midpoint && testIndex === i) {
            return customSignal(context, rule, 'BUY', { stopPrice: start.price - formationAtr * 0.1, targetPrice: end.price, targetR: null, maxBars: null, triggerIndex: end.confirmIndex, reasons: ['The first post-confirmation midpoint test closed back above the frozen swing midpoint.'] });
          }
          return none('The first midpoint test already occurred or failed to close back above it.');
        }
      } else {
        if (candle.high >= start.price) return none('The bearish swing start was breached; the midpoint setup is cancelled.');
        if (candle.high >= midpoint) {
          if (candle.close < midpoint && testIndex === i) {
            return customSignal(context, rule, 'SELL', { stopPrice: start.price + formationAtr * 0.1, targetPrice: end.price, targetR: null, maxBars: null, triggerIndex: end.confirmIndex, reasons: ['The first post-confirmation midpoint test closed back below the frozen swing midpoint.'] });
          }
          return none('The first midpoint test already occurred or failed to close back below it.');
        }
      }
    }
    return none('The most recent qualifying swing has not retested its midpoint.');
  }
  return none();
}

// EVERY_EVALUATOR

const evaluators: Partial<Record<number, RuleEvaluator>> = {
  13: eval13, 14: eval14, 15: eval15,
  19: eval19, 20: eval20, 21: eval21, 22: eval22, 23: eval23, 24: eval24,
  26: eval26, 27: eval27, 28: eval28, 29: eval29, 30: eval30,
  31: eval31, 32: eval32, 33: eval33, 34: eval34, 35: eval35, 36: eval36,
  37: eval37, 38: eval38, 39: eval39, 40: eval40, 41: eval41, 42: eval42,
  43: eval43, 44: eval44, 45: eval45, 46: eval46, 47: eval47, 48: eval48,
  49: eval49, 50: eval50, 51: eval51, 52: eval52, 53: eval53, 54: eval54,
  55: eval55, 56: eval56, 57: eval57, 58: eval58, 59: eval59, 60: eval60,
};

export function hasCatalogEvaluator(ruleId: number): boolean {
  return Boolean(evaluators[ruleId]);
}

export const RULE_MINIMUM_BARS: Readonly<Record<number, number>> = {
  13: 63, 14: 15, 15: 16, 19: 51, 20: 53, 21: 30, 22: 12, 23: 15, 24: 53,
  26: 35, 27: 22, 28: 155, 29: 33, 30: 21, 31: 21, 32: 140, 33: 22, 34: 25, 35: 10, 36: 18,
  37: 30, 38: 30, 39: 201, 40: 20, 41: 35, 42: 51, 43: 15, 44: 15, 45: 52,
  46: 22, 47: 18, 48: 23, 49: 20, 50: 20, 51: 20, 52: 20, 53: 23, 54: 20,
  55: 20, 56: 20, 57: 22, 58: 16, 59: 28, 60: 20,
};

export function getRuleReadiness(rule: RuleDefinition, timeframe: RuleTimeframe, availableBars?: number, synchronized?: SynchronizedSeries | null): RuleReadiness {
  if (!rule.timeframes.includes(timeframe)) return { status: 'not-applicable', reason: `This rule is defined for ${rule.timeframes.join(', ')}, not ${timeframe}.` };
  if (timeframe === '2h') return { status: 'blocked', reason: 'H2 is not supplied by Biquote; provide a validated resampled H2 series.' };
  if (rule.dataStatus === 'missing') return { status: 'blocked', reason: rule.note };
  if (rule.dataStatus === 'conditional' || rule.evaluation === 'definition') return { status: 'blocked', reason: rule.note };
  const synchronization = getSynchronizedRuleRequirement(rule.id);
  if (synchronization) {
    if (!synchronized) return { status: 'blocked', reason: `${rule.note} No synchronized ${synchronization.higherTimeframe} series was supplied.` };
    if (synchronized.timeframe !== synchronization.higherTimeframe) return { status: 'blocked', reason: `Rule ${rule.id} requires ${synchronization.higherTimeframe} data, not ${synchronized.timeframe}.` };
    if (synchronized.stale) return { status: 'blocked', reason: `The synchronized ${synchronization.higherTimeframe} series is stale; Rule ${rule.id} is non-tradable until a fresh validated refresh arrives.` };
    if (synchronized.candles.length < synchronization.minimumHigherBars) return { status: 'blocked', reason: `Need at least ${synchronization.minimumHigherBars} closed ${synchronization.higherTimeframe} candles; ${synchronized.candles.length} are available.` };
  }
  if (!evaluators[rule.id]) return { status: 'blocked', reason: 'The rule definition is encoded, but its evaluator has not been enabled.' };
  const minimumBars = RULE_MINIMUM_BARS[rule.id];
  if (availableBars !== undefined && minimumBars && availableBars < minimumBars) {
    return { status: 'blocked', reason: `Need at least ${minimumBars} closed ${timeframe} candles; ${availableBars} are available. Supply a longer validated series, or let the paper monitor accumulate history while it remains open.` };
  }
  return rule.evaluation === 'approximation'
    ? { status: 'approximation', reason: rule.note }
    : { status: 'ready', reason: rule.note };
}

export class CatalogEvaluator {
  private readonly cache = new Map<string, unknown>();

  constructor(
    private readonly candles: Candle[],
    private readonly timeframe: RuleTimeframe,
    private readonly synchronized: SynchronizedSeries | null = null,
  ) {}

  evaluate(ruleId: number, index = this.candles.length - 1): RuleEvaluation {
    const rule = getRuleDefinition(ruleId);
    if (!rule) return blocked(`Unknown rule ${ruleId}.`);
    const readiness = getRuleReadiness(rule, this.timeframe, this.candles.length, this.synchronized);
    if (readiness.status === 'blocked' || readiness.status === 'not-applicable') return { status: readiness.status, reason: readiness.reason };
    if (index < 0 || index >= this.candles.length) return insufficient('The requested candle is outside the series.');
    const evaluator = evaluators[ruleId];
    if (!evaluator) return blocked('The rule definition is encoded, but its evaluator has not been enabled.');
    return evaluator({ candles: this.candles, index, timeframe: this.timeframe, cache: this.cache, synchronized: this.synchronized }, rule);
  }

  /** Rule-specific exits retained alongside target/mean handling; stop and bar-time exits are disabled. */
  customExit(position: ExitPositionView, index = this.candles.length - 1): string | null {
    if (index <= position.entryIndex || index >= this.candles.length) return null;
    const context: RuleContext = { candles: this.candles, index, timeframe: this.timeframe, cache: this.cache, synchronized: this.synchronized };
    const candle = this.candles[index];
    const direction = position.direction;
    const ruleId = position.ruleId;

    if (ruleId === 29 && !synchronizedSeriesError(context, getSynchronizedRuleRequirement(29)!)) {
      const higher = rule29HigherDirection(context, index, new Map<string, unknown>());
      if (higher && higher.direction !== direction) return 'Completed H1 CCI direction changed against the position';
      const values = cciValues(context, 20);
      const adverseCross = direction === 'BUY'
        ? crossBelow(values[index], values[index - 1], 0, 0)
        : crossAbove(values[index], values[index - 1], 0, 0);
      if (adverseCross) return 'M5 CCI crossed zero against the position';
    }
    if (ruleId === 30 && !synchronizedSeriesError(context, getSynchronizedRuleRequirement(30)!)) {
      const higher = rule30HigherDirection(context, index, new Map<string, unknown>());
      if (higher && higher.direction !== direction) return 'Completed H4 EMA direction changed against the position';
    }
    if (ruleId === 20) {
      const average = smaValues(context, 50)[index];
      return finite(average) && (direction === 'BUY' ? candle.close < average : candle.close > average) ? 'Close back across SMA(50)' : null;
    }
    if (ruleId === 21) {
      const current = adxValues(context)[index];
      const prior = adxValues(context)[index - 1];
      const crossed = direction === 'BUY' ? crossBelow(current.plusDI, prior.plusDI, current.minusDI, prior.minusDI) : crossAbove(current.plusDI, prior.plusDI, current.minusDI, prior.minusDI);
      return crossed ? 'Opposite DI cross' : null;
    }
    if (ruleId === 22) {
      const current = cached(context, 'supertrend', () => supertrend(this.candles))[index];
      return current.direction !== (direction === 'BUY' ? 1 : -1) ? 'Supertrend direction flip' : null;
    }
    if (ruleId === 23) {
      const current = cached(context, 'sar', () => parabolicSar(this.candles))[index];
      return current.direction !== (direction === 'BUY' ? 1 : -1) ? 'Parabolic SAR flip' : null;
    }
    if (ruleId === 24) {
      const cloud = cached(context, 'ichimoku', () => ichimoku(this.candles))[index];
      return candle.close >= cloud.cloudLower && candle.close <= cloud.cloudUpper ? 'Close back inside the Ichimoku cloud' : null;
    }
    if (ruleId === 27) {
      const roc = cached(context, 'roc20', () => closes(context).map((close, i) => i >= 20 ? 100 * close / closes(context)[i - 20] - 100 : Number.NaN));
      return finite(roc[index]) && (direction === 'BUY' ? roc[index] <= 0 : roc[index] >= 0) ? 'ROC zero-line recross' : null;
    }
    if (ruleId === 31) {
      const edge = direction === 'BUY' ? rollingLow(this.candles, 10, index - 1) : rollingHigh(this.candles, 10, index - 1);
      return finite(edge) && (direction === 'BUY' ? candle.close < edge : candle.close > edge) ? 'Close past the opposite 10-bar channel' : null;
    }
    if (ruleId === 33) {
      const average = emaValues(context, 20)[index];
      return finite(average) && (direction === 'BUY' ? candle.close < average : candle.close > average) ? 'Close through the central EMA' : null;
    }
    if (ruleId === 38) {
      const value = rsiValues(context)[index];
      return finite(value) && (direction === 'BUY' ? value >= 50 : value <= 50) ? 'RSI reached 50' : null;
    }
    if (ruleId === 39) {
      const average = smaValues(context, 5)[index];
      return finite(average) && (direction === 'BUY' ? candle.close > average : candle.close < average) ? 'Close through SMA(5)' : null;
    }
    if (ruleId === 40) {
      const value = stochasticValues(context)[index].k;
      return finite(value) && (direction === 'BUY' ? value >= 50 : value <= 50) ? 'Stochastic %K reached 50' : null;
    }
    if (position.oppositeSignal) {
      const evaluation = this.evaluate(ruleId, index);
      if (evaluation.status === 'signal' && evaluation.signal?.direction !== direction) return 'Opposite rule signal';
    }
    return null;
  }
}
