import type { Candle } from '../types';
import { atr, ema, rsi } from './indicators';

export const PIP = 0.0001;

export function sma(values: number[], period: number): number[] {
  const result = Array<number>(values.length).fill(Number.NaN);
  if (period <= 0) return result;
  for (let i = period - 1; i < values.length; i += 1) {
    const window = values.slice(i - period + 1, i + 1);
    result[i] = window.every(Number.isFinite) ? window.reduce((sum, value) => sum + value, 0) / period : Number.NaN;
  }
  return result;
}

export function rollingHigh(candles: Candle[], period: number, endIndex: number): number {
  if (period <= 0 || endIndex < period - 1 || endIndex >= candles.length) return Number.NaN;
  return Math.max(...candles.slice(endIndex - period + 1, endIndex + 1).map((candle) => candle.high));
}

export function rollingLow(candles: Candle[], period: number, endIndex: number): number {
  if (period <= 0 || endIndex < period - 1 || endIndex >= candles.length) return Number.NaN;
  return Math.min(...candles.slice(endIndex - period + 1, endIndex + 1).map((candle) => candle.low));
}

export function rollingCloseHigh(candles: Candle[], period: number, endIndex: number): number {
  if (period <= 0 || endIndex < period - 1 || endIndex >= candles.length) return Number.NaN;
  return Math.max(...candles.slice(endIndex - period + 1, endIndex + 1).map((candle) => candle.close));
}

export function rollingCloseLow(candles: Candle[], period: number, endIndex: number): number {
  if (period <= 0 || endIndex < period - 1 || endIndex >= candles.length) return Number.NaN;
  return Math.min(...candles.slice(endIndex - period + 1, endIndex + 1).map((candle) => candle.close));
}

export interface BandPoint {
  middle: number;
  upper: number;
  lower: number;
  bandwidth: number;
  deviation: number;
}

export function bollinger(candles: Candle[], period = 20, multiplier = 2): BandPoint[] {
  const closes = candles.map((candle) => candle.close);
  const middle = sma(closes, period);
  return candles.map((_, index) => {
    if (index < period - 1 || !Number.isFinite(middle[index])) {
      return { middle: middle[index], upper: Number.NaN, lower: Number.NaN, bandwidth: Number.NaN, deviation: Number.NaN };
    }
    const window = closes.slice(index - period + 1, index + 1);
    const variance = window.reduce((sum, value) => sum + (value - middle[index]) ** 2, 0) / period;
    const deviation = Math.sqrt(variance);
    const upper = middle[index] + multiplier * deviation;
    const lower = middle[index] - multiplier * deviation;
    return { middle: middle[index], upper, lower, bandwidth: middle[index] === 0 ? Number.NaN : (upper - lower) / middle[index], deviation };
  });
}

export interface MacdPoint { line: number; signal: number; histogram: number }
export function macd(candles: Candle[], fastPeriod = 12, slowPeriod = 26, signalPeriod = 9): MacdPoint[] {
  const closes = candles.map((candle) => candle.close);
  const fast = ema(closes, fastPeriod);
  const slow = ema(closes, slowPeriod);
  const line = closes.map((_, index) => fast[index] - slow[index]);
  const signal = ema(line, signalPeriod);
  return closes.map((_, index) => ({ line: line[index], signal: signal[index], histogram: line[index] - signal[index] }));
}

export interface StochasticPoint { k: number; d: number; rawK: number }
export function stochastic(candles: Candle[], period = 14, smoothK = 3, smoothD = 3): StochasticPoint[] {
  const rawK = candles.map((_, index) => {
    const high = rollingHigh(candles, period, index);
    const low = rollingLow(candles, period, index);
    return Number.isFinite(high) && Number.isFinite(low) && high !== low ? ((candles[index].close - low) / (high - low)) * 100 : Number.NaN;
  });
  const k = sma(rawK, smoothK);
  const d = sma(k, smoothD);
  return candles.map((_, index) => ({ k: k[index], d: d[index], rawK: rawK[index] }));
}

export function cci(candles: Candle[], period = 20): number[] {
  const typical = candles.map((candle) => (candle.high + candle.low + candle.close) / 3);
  const average = sma(typical, period);
  return candles.map((_, index) => {
    if (index < period - 1 || !Number.isFinite(average[index])) return Number.NaN;
    const window = typical.slice(index - period + 1, index + 1);
    const deviation = window.reduce((sum, value) => sum + Math.abs(value - average[index]), 0) / period;
    return deviation === 0 ? 0 : (typical[index] - average[index]) / (0.015 * deviation);
  });
}

export interface AdxPoint { plusDI: number; minusDI: number; adx: number }
export function directionalMovement(candles: Candle[], period = 14): AdxPoint[] {
  const result = candles.map(() => ({ plusDI: Number.NaN, minusDI: Number.NaN, adx: Number.NaN }));
  if (candles.length <= period * 2) return result;
  const trueRange = Array<number>(candles.length).fill(0);
  const plusDM = Array<number>(candles.length).fill(0);
  const minusDM = Array<number>(candles.length).fill(0);
  const dx = Array<number>(candles.length).fill(Number.NaN);
  let smoothedTR = 0;
  let smoothedPlus = 0;
  let smoothedMinus = 0;
  let previousAdx = Number.NaN;

  for (let i = 1; i < candles.length; i += 1) {
    const current = candles[i];
    const previous = candles[i - 1];
    trueRange[i] = Math.max(current.high - current.low, Math.abs(current.high - previous.close), Math.abs(current.low - previous.close));
    const upMove = current.high - previous.high;
    const downMove = previous.low - current.low;
    plusDM[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDM[i] = downMove > upMove && downMove > 0 ? downMove : 0;

    if (i <= period) {
      smoothedTR += trueRange[i];
      smoothedPlus += plusDM[i];
      smoothedMinus += minusDM[i];
    } else {
      smoothedTR = smoothedTR - smoothedTR / period + trueRange[i];
      smoothedPlus = smoothedPlus - smoothedPlus / period + plusDM[i];
      smoothedMinus = smoothedMinus - smoothedMinus / period + minusDM[i];
    }
    if (i < period || smoothedTR === 0) continue;
    const plus = 100 * smoothedPlus / smoothedTR;
    const minus = 100 * smoothedMinus / smoothedTR;
    const denominator = plus + minus;
    dx[i] = denominator === 0 ? 0 : 100 * Math.abs(plus - minus) / denominator;
    result[i].plusDI = plus;
    result[i].minusDI = minus;
    if (i === period * 2 - 1) {
      const initial = dx.slice(period, period * 2);
      previousAdx = initial.every(Number.isFinite) ? initial.reduce((sum, value) => sum + value, 0) / period : Number.NaN;
    } else if (i >= period * 2 && Number.isFinite(previousAdx)) {
      previousAdx = (previousAdx * (period - 1) + dx[i]) / period;
    }
    result[i].adx = previousAdx;
  }
  return result;
}

export interface SupertrendPoint { direction: 1 | -1; upper: number; lower: number }
export function supertrend(candles: Candle[], period = 10, multiplier = 3): SupertrendPoint[] {
  const average = atr(candles, period);
  const result: SupertrendPoint[] = [];
  let previousUpper = Number.NaN;
  let previousLower = Number.NaN;
  let previousDirection: 1 | -1 = 1;
  for (let i = 0; i < candles.length; i += 1) {
    const candle = candles[i];
    if (!Number.isFinite(average[i])) {
      result.push({ direction: previousDirection, upper: Number.NaN, lower: Number.NaN });
      continue;
    }
    const midpoint = (candle.high + candle.low) / 2;
    const basicUpper = midpoint + multiplier * average[i];
    const basicLower = midpoint - multiplier * average[i];
    const upper = i === 0 || !Number.isFinite(previousUpper) || basicUpper < previousUpper || candles[i - 1].close > previousUpper ? basicUpper : previousUpper;
    const lower = i === 0 || !Number.isFinite(previousLower) || basicLower > previousLower || candles[i - 1].close < previousLower ? basicLower : previousLower;
    let direction: 1 | -1;
    if (i === 0 || !Number.isFinite(previousUpper) || !Number.isFinite(previousLower)) direction = candle.close >= midpoint ? 1 : -1;
    else if (previousDirection === 1) direction = candle.close < lower ? -1 : 1;
    else direction = candle.close > upper ? 1 : -1;
    result.push({ direction, upper, lower });
    previousUpper = upper;
    previousLower = lower;
    previousDirection = direction;
  }
  return result;
}

export interface SarPoint { sar: number; direction: 1 | -1 }
export function parabolicSar(candles: Candle[], start = 0.02, step = 0.02, maximum = 0.2): SarPoint[] {
  if (!candles.length) return [];
  const result: SarPoint[] = [{ sar: candles[0].low, direction: 1 }];
  let direction: 1 | -1 = candles.length > 1 && candles[1].close < candles[0].close ? -1 : 1;
  let sar = direction === 1 ? candles[0].low : candles[0].high;
  let extreme = direction === 1 ? candles[0].high : candles[0].low;
  let acceleration = start;
  result[0] = { sar, direction };
  for (let i = 1; i < candles.length; i += 1) {
    const previous = candles[i - 1];
    const current = candles[i];
    sar = sar + acceleration * (extreme - sar);
    if (direction === 1) {
      sar = Math.min(sar, previous.low, i > 1 ? candles[i - 2].low : previous.low);
      if (current.low < sar) {
        direction = -1;
        sar = extreme;
        extreme = current.low;
        acceleration = start;
      } else if (current.high > extreme) {
        extreme = current.high;
        acceleration = Math.min(maximum, acceleration + step);
      }
    } else {
      sar = Math.max(sar, previous.high, i > 1 ? candles[i - 2].high : previous.high);
      if (current.high > sar) {
        direction = 1;
        sar = extreme;
        extreme = current.high;
        acceleration = start;
      } else if (current.low < extreme) {
        extreme = current.low;
        acceleration = Math.min(maximum, acceleration + step);
      }
    }
    result.push({ sar, direction });
  }
  return result;
}

export interface IchimokuPoint { conversion: number; base: number; cloudUpper: number; cloudLower: number }
export function ichimoku(candles: Candle[]): IchimokuPoint[] {
  return candles.map((_, index) => {
    const high9 = rollingHigh(candles, 9, index);
    const low9 = rollingLow(candles, 9, index);
    const high26 = rollingHigh(candles, 26, index);
    const low26 = rollingLow(candles, 26, index);
    const high52 = rollingHigh(candles, 52, index);
    const low52 = rollingLow(candles, 52, index);
    const conversion = (high9 + low9) / 2;
    const base = (high26 + low26) / 2;
    const spanA = (conversion + base) / 2;
    const spanB = (high52 + low52) / 2;
    return { conversion, base, cloudUpper: Math.max(spanA, spanB), cloudLower: Math.min(spanA, spanB) };
  });
}

export interface Swing {
  index: number;
  confirmIndex: number;
  price: number;
  kind: 'high' | 'low';
}

/** A pivot is visible only after two later closed bars (confirmIndex = index + 2). */
export function confirmedSwings(candles: Candle[], throughIndex: number, kind: 'high' | 'low', lookback = 60): Swing[] {
  const swings: Swing[] = [];
  const first = Math.max(2, throughIndex - lookback - 2);
  const last = Math.min(candles.length - 3, throughIndex - 2);
  for (let i = first; i <= last; i += 1) {
    const price = kind === 'high' ? candles[i].high : candles[i].low;
    const before = [candles[i - 2], candles[i - 1]];
    const after = [candles[i + 1], candles[i + 2]];
    const qualifies = kind === 'high'
      ? before.every((candle) => price > candle.high) && after.every((candle) => price > candle.high)
      : before.every((candle) => price < candle.low) && after.every((candle) => price < candle.low);
    if (qualifies) swings.push({ index: i, confirmIndex: i + 2, price, kind });
  }
  return swings;
}

export function alternatingSwings(candles: Candle[], throughIndex: number, lookback = 60): Swing[] {
  const highs = confirmedSwings(candles, throughIndex, 'high', lookback);
  const lows = confirmedSwings(candles, throughIndex, 'low', lookback);
  const ordered = [...highs, ...lows].sort((a, b) => a.index - b.index || a.confirmIndex - b.confirmIndex);
  const alternating: Swing[] = [];
  for (const swing of ordered) {
    const previous = alternating[alternating.length - 1];
    if (!previous || previous.kind !== swing.kind) {
      alternating.push(swing);
      continue;
    }
    // The glossary keeps only the more extreme of consecutive same-type pivots.
    if (swing.kind === 'high' ? swing.price > previous.price : swing.price < previous.price) {
      alternating[alternating.length - 1] = swing;
    }
  }
  return alternating;
}

export function rsiSeries(candles: Candle[], period = 14): number[] {
  return rsi(candles, period);
}

export function atrSeries(candles: Candle[], period = 14): number[] {
  return atr(candles, period);
}

export function finite(...values: number[]): boolean {
  return values.every((value) => Number.isFinite(value));
}

export function crossAbove(current: number, previous: number, levelCurrent: number, levelPrevious = levelCurrent): boolean {
  return finite(current, previous, levelCurrent, levelPrevious) && previous <= levelPrevious && current > levelCurrent;
}

export function crossBelow(current: number, previous: number, levelCurrent: number, levelPrevious = levelCurrent): boolean {
  return finite(current, previous, levelCurrent, levelPrevious) && previous >= levelPrevious && current < levelCurrent;
}
