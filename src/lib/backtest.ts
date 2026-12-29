import type { BacktestResult, Candle, Pair, StrategyConfig, Timeframe } from '../types';
import { calculateIndicators } from './indicators';
import { detectSignal, evaluateSignal } from './signals';

/**
 * @deprecated Legacy original-detector experiment retained only for regression
 * tests. It performs no market-source validation and is not connected to any UI.
 * Only target-closed trades enter the realized ledger; unresolved active setups
 * are not converted into stop/time exits or open-position accounting.
 * Never call it with generated/demo candles or present its output as market
 * history. Use catalogBacktest.ts with validated Biquote/CSV closes instead.
 */
export function runBacktest(
  candles: Candle[],
  config: StrategyConfig,
  pair: Pair,
  timeframe: Timeframe,
  initialBalance = 10000,
  maxBars = 24,
): BacktestResult {
  const points = calculateIndicators(candles, config);
  const trades: BacktestResult['trades'] = [];
  const equity = [{ time: candles[0]?.time ?? Date.now(), balance: initialBalance }];
  let balance = initialBalance;
  let peak = initialBalance;
  let maxDrawdown = 0;

  for (let i = config.slowEma; i < candles.length - 1; i += 1) {
    if (balance <= 0) break;
    const signal = detectSignal(candles, points, i, config, pair, timeframe);
    if (!signal) continue;
    const riskAmount = balance * (config.riskPercent / 100);
    const trade = evaluateSignal(candles, signal, maxBars, riskAmount, balance);
    if (trade.status === 'active') continue;
    balance += trade.pnl;
    trade.balanceAfter = balance;
    trades.push(trade);
    equity.push({ time: trade.exitTime, balance });
    peak = Math.max(peak, balance);
    const drawdown = peak === 0 ? 0 : ((peak - balance) / peak) * 100;
    maxDrawdown = Math.max(maxDrawdown, drawdown);
    i = trade.exitIndex;
  }

  const wins = trades.filter((trade) => trade.pnl > 0);
  const losses = trades.filter((trade) => trade.pnl < 0);
  const grossProfit = wins.reduce((sum, trade) => sum + trade.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + trade.pnl, 0));
  const totalR = trades.reduce((sum, trade) => sum + trade.pnlR, 0);

  return {
    trades,
    equity,
    initialBalance,
    finalBalance: balance,
    netReturn: initialBalance === 0 ? 0 : ((balance - initialBalance) / initialBalance) * 100,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    profitFactor: grossLoss === 0 ? (grossProfit > 0 ? Number.POSITIVE_INFINITY : 0) : grossProfit / grossLoss,
    maxDrawdown,
    expectancyR: trades.length ? totalR / trades.length : 0,
    totalTrades: trades.length,
  };
}
