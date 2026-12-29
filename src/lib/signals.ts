import type {
  Candle,
  Direction,
  IndicatorPoint,
  MarketAnalysis,
  Pair,
  Signal,
  StrategyConfig,
  Timeframe,
  Trade,
} from '../types';
import { calculateIndicators } from './indicators';

export const DEFAULT_STRATEGY: StrategyConfig = {
  name: 'Trend + momentum',
  fastEma: 20,
  slowEma: 50,
  rsiPeriod: 14,
  rsiBuy: 52,
  rsiSell: 48,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  atrPeriod: 14,
  stopAtr: 1.5,
  rewardRisk: 2,
  minConfidence: 60,
  riskPercent: 1,
  direction: 'BOTH',
};

export function validateStrategy(config: StrategyConfig): string | null {
  const periods = [config.fastEma, config.slowEma, config.rsiPeriod, config.macdFast, config.macdSlow, config.macdSignal, config.atrPeriod];
  if (periods.some((value) => !Number.isInteger(value) || value < 2)) return 'Indicator periods must be whole numbers of at least 2.';
  if (config.fastEma >= config.slowEma) return 'Fast EMA must be smaller than slow EMA.';
  if (config.macdFast >= config.macdSlow) return 'MACD fast period must be smaller than its slow period.';
  if (config.rsiBuy < 50 || config.rsiBuy > 72 || config.rsiSell < 28 || config.rsiSell > 50 || config.rsiBuy <= config.rsiSell) {
    return 'Use a bullish RSI from 50–72 and a lower bearish RSI from 28–50.';
  }
  if (!Number.isFinite(config.minConfidence) || config.minConfidence < 50 || config.minConfidence > 95) return 'Minimum confidence must be between 50 and 95.';
  if (!Number.isFinite(config.stopAtr) || config.stopAtr <= 0 || !Number.isFinite(config.rewardRisk) || config.rewardRisk <= 0) return 'Stop and target values must be positive.';
  if (!Number.isFinite(config.riskPercent) || config.riskPercent <= 0 || config.riskPercent > 100) return 'Risk per trade must be greater than 0 and no more than 100%.';
  if (!['BOTH', 'BUY', 'SELL'].includes(config.direction)) return 'Choose a valid direction filter.';
  return null;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function detectSignal(
  candles: Candle[],
  points: IndicatorPoint[],
  index: number,
  config: StrategyConfig,
  pair: Pair,
  timeframe: Timeframe,
): Signal | null {
  const candle = candles[index];
  const point = points[index];
  const previous = points[index - 1];
  if (!candle || !point || !previous) return null;
  const values = [point.emaFast, point.emaSlow, point.rsi, point.macdHistogram, point.atr, previous.macdHistogram];
  if (values.some((value) => !Number.isFinite(value)) || point.atr <= 0) return null;

  const bullish = candle.close > point.emaFast
    && point.emaFast > point.emaSlow
    && point.rsi >= config.rsiBuy
    && point.rsi <= 72
    && point.macdHistogram > 0;
  const bearish = candle.close < point.emaFast
    && point.emaFast < point.emaSlow
    && point.rsi <= config.rsiSell
    && point.rsi >= 28
    && point.macdHistogram < 0;

  let direction: Direction | null = null;
  if (bullish && config.direction !== 'SELL') direction = 'BUY';
  if (bearish && config.direction !== 'BUY') direction = 'SELL';
  if (!direction) return null;

  const atr = point.atr;
  const trendStrength = clamp((Math.abs(point.emaFast - point.emaSlow) / atr) * 9, 0, 12);
  const momentumStrength = clamp((direction === 'BUY' ? point.rsi - 50 : 50 - point.rsi) * 0.55, 0, 10);
  const macdStrength = clamp((Math.abs(point.macdHistogram) / atr) * 24, 0, 8);
  const confidence = Math.round(clamp(50 + trendStrength + momentumStrength + macdStrength + 7, 0, 96));
  if (confidence < config.minConfidence) return null;

  const stopDistance = atr * config.stopAtr;
  const stopLoss = direction === 'BUY' ? candle.close - stopDistance : candle.close + stopDistance;
  const takeProfit = direction === 'BUY'
    ? candle.close + stopDistance * config.rewardRisk
    : candle.close - stopDistance * config.rewardRisk;
  if (stopLoss <= 0 || takeProfit <= 0) return null;

  const reasons = direction === 'BUY'
    ? [
        `Price above EMA ${config.fastEma}; fast EMA is above EMA ${config.slowEma}`,
        `RSI at ${point.rsi.toFixed(1)} confirms bullish momentum`,
        'MACD histogram is above zero',
      ]
    : [
        `Price below EMA ${config.fastEma}; fast EMA is below EMA ${config.slowEma}`,
        `RSI at ${point.rsi.toFixed(1)} confirms bearish momentum`,
        'MACD histogram is below zero',
      ];

  return {
    id: `${pair}-${timeframe}-${candle.time}-${index}`,
    pair,
    timeframe,
    direction,
    timestamp: candle.time,
    entryIndex: index,
    entry: candle.close,
    stopLoss,
    takeProfit,
    confidence,
    rewardRisk: config.rewardRisk,
    reasons,
    indicators: point,
  };
}

export function analyzeMarket(
  candles: Candle[],
  config: StrategyConfig,
  pair: Pair,
  timeframe: Timeframe,
): MarketAnalysis {
  const points = calculateIndicators(candles, config);
  const index = candles.length - 1;
  const latest = points[index];
  const previous = points[index - 1] ?? latest;
  const signal = detectSignal(candles, points, index, config, pair, timeframe);
  const bias: Direction | 'NEUTRAL' = latest.emaFast > latest.emaSlow && latest.macdHistogram > 0
    ? 'BUY'
    : latest.emaFast < latest.emaSlow && latest.macdHistogram < 0 ? 'SELL' : 'NEUTRAL';
  return { signal, latest, previous, bias };
}

/** Evaluates only bars after entry. If stop and target share a bar, stop is assumed first (conservative). */
export function evaluateSignal(
  candles: Candle[],
  signal: Signal,
  maxBars = 24,
  riskAmount = 0,
  balanceAfter = 0,
): Trade {
  const riskPerUnit = Math.abs(signal.entry - signal.stopLoss);
  const finalIndex = Math.min(candles.length - 1, signal.entryIndex + maxBars);
  let status: Trade['status'] = finalIndex < signal.entryIndex + maxBars ? 'active' : 'expired';
  let exitIndex = finalIndex;
  let exitPrice = candles[finalIndex]?.close ?? signal.entry;

  for (let i = signal.entryIndex + 1; i <= finalIndex; i += 1) {
    const candle = candles[i];
    const hitStop = signal.direction === 'BUY'
      ? candle.low <= signal.stopLoss
      : candle.high >= signal.stopLoss;
    const hitTarget = signal.direction === 'BUY'
      ? candle.high >= signal.takeProfit
      : candle.low <= signal.takeProfit;

    if (hitStop || hitTarget) {
      const gapOpen = signal.direction === 'BUY'
        ? candle.open <= signal.stopLoss || candle.open >= signal.takeProfit
        : candle.open >= signal.stopLoss || candle.open <= signal.takeProfit;
      if (hitStop) {
        status = 'stop';
        exitPrice = gapOpen && (signal.direction === 'BUY' ? candle.open <= signal.stopLoss : candle.open >= signal.stopLoss)
          ? candle.open
          : signal.stopLoss;
      } else {
        status = 'target';
        exitPrice = gapOpen && (signal.direction === 'BUY' ? candle.open >= signal.takeProfit : candle.open <= signal.takeProfit)
          ? candle.open
          : signal.takeProfit;
      }
      exitIndex = i;
      break;
    }
  }

  const pnlR = riskPerUnit === 0 ? 0 : ((signal.direction === 'BUY' ? 1 : -1) * (exitPrice - signal.entry)) / riskPerUnit;
  return {
    signal,
    status,
    exitIndex,
    exitTime: candles[exitIndex]?.time ?? signal.timestamp,
    exitPrice,
    pnlR,
    pnl: pnlR * riskAmount,
    balanceAfter,
  };
}
