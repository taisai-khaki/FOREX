import type { Candle, Pair, StrategyConfig, Timeframe, Trade } from '../types';
import { calculateIndicators } from './indicators';
import { detectSignal, evaluateSignal } from './signals';

/**
 * Reconstructs original-detector events and their subsequently observed outcomes.
 * This is not the 72-rule catalogue backtester and must not be presented as one.
 * The UI labels the outcome with its actual feed source; generated demo outcomes
 * are explicitly simulated and are never historical evidence.
 */
export function buildSignalHistory(
  candles: Candle[],
  config: StrategyConfig,
  pair: Pair,
  timeframe: Timeframe,
  maxBars = 18,
): Trade[] {
  const points = calculateIndicators(candles, config);
  const trades: Trade[] = [];
  let lastEntry = -100;
  const start = Math.max(config.slowEma, candles.length - 70);

  for (let i = start; i < candles.length; i += 1) {
    if (i - lastEntry < 7) continue;
    const signal = detectSignal(candles, points, i, config, pair, timeframe);
    if (!signal) continue;
    trades.push(evaluateSignal(candles, signal, maxBars));
    lastEntry = i;
  }
  return trades.sort((a, b) => b.signal.timestamp - a.signal.timestamp);
}
