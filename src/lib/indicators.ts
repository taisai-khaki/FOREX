import type { Candle, IndicatorPoint, StrategyConfig } from '../types';

export function ema(values: number[], period: number): number[] {
  const result = Array<number>(values.length).fill(Number.NaN);
  if (period <= 0 || values.length < period) return result;
  const alpha = 2 / (period + 1);
  let sum = 0;
  let validCount = 0;
  let seeded = false;
  let previous = 0;

  for (let i = 0; i < values.length; i += 1) {
    const value = values[i];
    if (!Number.isFinite(value)) continue;
    if (!seeded) {
      sum += value;
      validCount += 1;
      if (validCount === period) {
        previous = sum / period;
        result[i] = previous;
        seeded = true;
      }
    } else {
      previous = value * alpha + previous * (1 - alpha);
      result[i] = previous;
    }
  }
  return result;
}

export function rsi(candles: Candle[], period = 14): number[] {
  const result = Array<number>(candles.length).fill(Number.NaN);
  if (candles.length <= period) return result;
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i += 1) {
    const change = candles[i].close - candles[i - 1].close;
    gains += Math.max(change, 0);
    losses += Math.max(-change, 0);
  }

  let averageGain = gains / period;
  let averageLoss = losses / period;
  result[period] = averageLoss === 0 ? 100 : 100 - 100 / (1 + averageGain / averageLoss);

  for (let i = period + 1; i < candles.length; i += 1) {
    const change = candles[i].close - candles[i - 1].close;
    averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
    averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
    result[i] = averageLoss === 0 ? 100 : 100 - 100 / (1 + averageGain / averageLoss);
  }
  return result;
}

export function atr(candles: Candle[], period = 14): number[] {
  const result = Array<number>(candles.length).fill(Number.NaN);
  if (candles.length <= period) return result;
  const trueRanges = candles.map((candle, i) => {
    if (i === 0) return candle.high - candle.low;
    const previousClose = candles[i - 1].close;
    return Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose),
    );
  });

  let average = trueRanges.slice(1, period + 1).reduce((sum, value) => sum + value, 0) / period;
  result[period] = average;
  for (let i = period + 1; i < candles.length; i += 1) {
    average = (average * (period - 1) + trueRanges[i]) / period;
    result[i] = average;
  }
  return result;
}

export function calculateIndicators(candles: Candle[], config: StrategyConfig): IndicatorPoint[] {
  const closes = candles.map((candle) => candle.close);
  const fast = ema(closes, config.fastEma);
  const slow = ema(closes, config.slowEma);
  const macdFast = ema(closes, config.macdFast);
  const macdSlow = ema(closes, config.macdSlow);
  const macdLine = closes.map((_, i) => macdFast[i] - macdSlow[i]);
  const macdSignal = ema(macdLine, config.macdSignal);
  const relativeStrength = rsi(candles, config.rsiPeriod);
  const averageTrueRange = atr(candles, config.atrPeriod);

  return candles.map((_, i) => ({
    emaFast: fast[i],
    emaSlow: slow[i],
    rsi: relativeStrength[i],
    macd: macdLine[i],
    macdSignal: macdSignal[i],
    macdHistogram: macdLine[i] - macdSignal[i],
    atr: averageTrueRange[i],
  }));
}
