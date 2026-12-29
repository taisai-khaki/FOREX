import type { Candle } from '../types';
import {
  getRuleDefinition,
  getSynchronizedRuleRequirement,
  ruleTimeframeMilliseconds,
  type RuleEvaluationKind,
  type RuleTimeframe,
} from './ruleCatalog';
import { CatalogEvaluator, findCompletedHigherTimeframeBar, getRuleReadiness, RULE_MINIMUM_BARS, type SynchronizedSeries } from './ruleEngine';
import {
  closePaperPosition,
  evaluatePaperExit,
  getPaperSessionGate,
  markPaperPosition,
  openPaperPosition,
  validatePaperSettings,
  type PaperDataKind,
  type PaperPosition,
  type PaperPositionStatus,
  type PaperSettings,
} from './paperTrading';

/** Generated demo candles are deliberately not a valid historical-evidence source. */
export type CatalogBacktestSource = Exclude<PaperDataKind, 'demo'>;
export type CatalogBacktestStatus = 'ok' | 'blocked' | 'not-applicable';

export interface CatalogBacktestResult {
  ruleId: number;
  ruleName: string;
  timeframe: RuleTimeframe;
  source: CatalogBacktestSource;
  evaluation: RuleEvaluationKind;
  status: CatalogBacktestStatus;
  reason: string | null;
  candles: number;
  barsProcessed: number;
  dataStartTime: number | null;
  dataEndTime: number | null;
  synchronizedTimeframe: RuleTimeframe | null;
  synchronizedCandles: number;
  synchronizedDataStartTime: number | null;
  synchronizedDataEndTime: number | null;
  synchronizedLabel: string | null;
  trades: PaperPosition[];
  openPosition: PaperPosition | null;
  openTrades: number;
  equity: { time: number; balance: number }[];
  initialBalance: number;
  realizedBalance: number;
  finalBalance: number;
  realizedPnl: number;
  unrealizedPnl: number;
  netPnl: number;
  netReturn: number;
  winRate: number;
  profitFactor: number;
  maxDrawdown: number;
  expectancyR: number;
  totalTrades: number;
  sessionBoundaryBars: number;
  sessionApproximateExits: number;
}

export interface HistoricalSeriesStats {
  gapCount: number;
  backfilledCount: number;
  firstOpenTime: number | null;
  lastCloseTime: number | null;
}

export function getHistoricalSeriesStats(candles: Candle[], timeframe: RuleTimeframe): HistoricalSeriesStats {
  const interval = ruleTimeframeMilliseconds(timeframe);
  let gapCount = 0;
  for (let index = 1; index < candles.length; index += 1) {
    if (candles[index].time - candles[index - 1].time > interval) gapCount += 1;
  }
  return {
    gapCount,
    backfilledCount: candles.filter((candle) => candle.backfilled === true).length,
    firstOpenTime: candles[0]?.time ?? null,
    lastCloseTime: candles.length ? candles[candles.length - 1].time + interval : null,
  };
}

/**
 * Reject duplicate, higher-frequency, irregular, or unverifiable series before
 * they can produce apparent historical evidence. Weekend/holiday gaps are kept.
 */
export function validateHistoricalCandles(candles: Candle[], timeframe: RuleTimeframe): string | null {
  if (candles.length < 60) return `Need at least 60 closed candles; received ${candles.length}.`;
  const interval = ruleTimeframeMilliseconds(timeframe);
  let exactIntervalPairs = 0;
  for (let index = 0; index < candles.length; index += 1) {
    const candle = candles[index];
    const values = [candle.time, candle.open, candle.high, candle.low, candle.close, candle.volume];
    if (!values.every(Number.isFinite) || candle.time <= 0 || [candle.open, candle.high, candle.low, candle.close].some((value) => value <= 0) || candle.volume < 0) {
      return `Invalid timestamp, OHLC value, or volume at candle ${index + 1}.`;
    }
    if (candle.high < Math.max(candle.open, candle.close) || candle.low > Math.min(candle.open, candle.close) || candle.low > candle.high) {
      return `Invalid OHLC range at candle ${index + 1}.`;
    }
    if (candle.backfilled !== undefined && typeof candle.backfilled !== 'boolean') return `Invalid backfilled flag at candle ${index + 1}.`;
    if (index === 0) continue;
    const delta = candle.time - candles[index - 1].time;
    if (delta <= 0) return `Candle timestamps must be unique and strictly increasing; check candle ${index + 1}.`;
    if (delta < interval || delta % interval !== 0) {
      return `Candle ${index + 1} is not aligned to the selected ${timeframe} interval. Import one row per closed ${timeframe} candle.`;
    }
    if (delta === interval) exactIntervalPairs += 1;
  }
  if (!exactIntervalPairs) return `Could not verify the ${timeframe} interval: no adjacent pair is exactly ${interval / 60000} minutes apart.`;
  return null;
}

/** Validate the paired window across every base bar that the simulation will visit. */
export function validateSynchronizedHistoricalSeries(
  baseCandles: Candle[],
  baseTimeframe: RuleTimeframe,
  higher: SynchronizedSeries,
  ruleId: number,
  startIndex = 0,
): string | null {
  const requirement = getSynchronizedRuleRequirement(ruleId);
  if (!requirement) return null;
  if (baseTimeframe !== requirement.baseTimeframe) return `Rule ${ruleId} requires ${requirement.baseTimeframe} base data, not ${baseTimeframe}.`;
  if (higher.timeframe !== requirement.higherTimeframe) return `Rule ${ruleId} requires synchronized ${requirement.higherTimeframe} data, not ${higher.timeframe}.`;
  const higherError = validateHistoricalCandles(higher.candles, higher.timeframe);
  if (higherError) return `Synchronized ${higher.timeframe} series: ${higherError}`;
  if (higher.candles.length < requirement.minimumHigherBars) return `Need at least ${requirement.minimumHigherBars} synchronized ${higher.timeframe} candles; ${higher.candles.length} are available.`;
  // startIndex is the first evaluation bar, not the first bar touched by its
  // setup. Include Rule 29's 12-bar lookback and Rule 30's prior touch bar so
  // an early simulated evaluation cannot hide an unvalidated alignment gap.
  const firstRequiredIndex = Math.max(1, startIndex - requirement.alignmentWindowBars + 1);
  for (let index = firstRequiredIndex; index < baseCandles.length; index += 1) {
    const higherIndex = findCompletedHigherTimeframeBar(baseCandles, baseTimeframe, index, higher.candles, higher.timeframe);
    if (higherIndex < 0) {
      const closeTime = baseCandles[index].time + ruleTimeframeMilliseconds(baseTimeframe);
      return `Rule ${ruleId} has no fresh completed ${higher.timeframe} bar aligned to the ${baseTimeframe} close at ${new Date(closeTime).toISOString()}. Supply overlapping synchronized history.`;
    }
  }
  return null;
}

function baseResult(
  ruleId: number,
  timeframe: RuleTimeframe,
  source: CatalogBacktestSource,
  candles: Candle[],
  settings: PaperSettings,
): CatalogBacktestResult {
  const rule = getRuleDefinition(ruleId);
  const interval = ruleTimeframeMilliseconds(timeframe);
  return {
    ruleId,
    ruleName: rule?.name ?? `Rule ${ruleId}`,
    timeframe,
    source,
    evaluation: rule?.evaluation ?? 'definition',
    status: 'blocked',
    reason: null,
    candles: candles.length,
    barsProcessed: 0,
    dataStartTime: candles[0]?.time ?? null,
    dataEndTime: candles.length ? candles[candles.length - 1].time + interval : null,
    synchronizedTimeframe: null,
    synchronizedCandles: 0,
    synchronizedDataStartTime: null,
    synchronizedDataEndTime: null,
    synchronizedLabel: null,
    trades: [],
    openPosition: null,
    openTrades: 0,
    equity: [{ time: candles[0]?.time ?? 0, balance: settings.startingBalance }],
    initialBalance: settings.startingBalance,
    realizedBalance: settings.startingBalance,
    finalBalance: settings.startingBalance,
    realizedPnl: 0,
    unrealizedPnl: 0,
    netPnl: 0,
    netReturn: 0,
    winRate: 0,
    profitFactor: 0,
    maxDrawdown: 0,
    expectancyR: 0,
    totalTrades: 0,
    sessionBoundaryBars: 0,
    sessionApproximateExits: 0,
  };
}

/**
 * Independent, single-rule historical simulation. Every evaluator sees only the
 * current and prior closes; open risk is marked at each close for equity/drawdown.
 * Results are separate experiments, never a combined portfolio.
 */
export function runCatalogBacktest(
  candles: Candle[],
  ruleId: number,
  timeframe: RuleTimeframe,
  settings: PaperSettings,
  source: CatalogBacktestSource,
  synchronized: SynchronizedSeries | null = null,
): CatalogBacktestResult {
  const result = baseResult(ruleId, timeframe, source, candles, settings);
  if (synchronized) {
    const synchronizedInterval = ruleTimeframeMilliseconds(synchronized.timeframe);
    result.synchronizedTimeframe = synchronized.timeframe;
    result.synchronizedCandles = synchronized.candles.length;
    result.synchronizedDataStartTime = synchronized.candles[0]?.time ?? null;
    result.synchronizedDataEndTime = synchronized.candles.length ? synchronized.candles[synchronized.candles.length - 1].time + synchronizedInterval : null;
    result.synchronizedLabel = synchronized.label ?? null;
  }
  const rule = getRuleDefinition(ruleId);
  if (!rule) {
    result.reason = `Unknown rule ${ruleId}.`;
    return result;
  }
  const settingsError = validatePaperSettings(settings);
  if (settingsError) {
    result.reason = settingsError;
    return result;
  }
  const seriesError = validateHistoricalCandles(candles, timeframe);
  if (seriesError) {
    result.reason = seriesError;
    return result;
  }
  const startIndex = Math.max(1, (RULE_MINIMUM_BARS[ruleId] ?? 2) - 1);
  const readiness = getRuleReadiness(rule, timeframe, candles.length, synchronized);
  if (readiness.status === 'blocked' || readiness.status === 'not-applicable') {
    result.status = readiness.status;
    result.reason = readiness.reason;
    return result;
  }
  const synchronizationError = synchronized
    ? validateSynchronizedHistoricalSeries(candles, timeframe, synchronized, ruleId, startIndex)
    : null;
  if (synchronizationError) {
    result.status = 'blocked';
    result.reason = synchronizationError;
    return result;
  }

  const interval = ruleTimeframeMilliseconds(timeframe);
  const evaluator = new CatalogEvaluator(candles, timeframe, synchronized);
  const consumedSignals = new Set<string>();
  const trades: PaperPosition[] = [];
  const equity = result.equity;
  let balance = settings.startingBalance;
  let position: PaperPosition | null = null;
  let peak = balance;
  let maxDrawdown = 0;

  const closeAt = (
    marketPrice: number,
    index: number,
    time: number,
    reason: string,
    status: Exclude<PaperPositionStatus, 'open'>,
    sessionApproximation = false,
  ) => {
    if (!position) return;
    const closed = closePaperPosition(position, marketPrice, index, time, { reason, status }, balance);
    balance = closed.balance;
    trades.push(closed.position);
    position = null;
    if (sessionApproximation) result.sessionApproximateExits += 1;
  };

  for (let index = startIndex; index < candles.length; index += 1) {
    const candle = candles[index];
    const closeTime = candle.time + interval;
    const openGate = getPaperSessionGate(candle.time);
    const beforeCloseGate = getPaperSessionGate(closeTime - 1);
    const closeGate = getPaperSessionGate(closeTime);
    // Endpoint checks catch the fixed five-minute cutoff even inside an H1/H4 bar.
    const sessionBoundary = !openGate.open || !beforeCloseGate.open || !closeGate.open;
    let exited = false;
    if (sessionBoundary) result.sessionBoundaryBars += 1;

    if (position) {
      if (!openGate.open) {
        closeAt(candle.open, index, candle.time, `${openGate.reason}; closed-session bar-open approximation`, 'session', true);
        exited = true;
      } else if (sessionBoundary) {
        // OHLC cannot sequence a retained exit and the 16:55 cutoff inside one bar.
        // Do not claim that sequence: use a visible close-price approximation and skip re-entry.
        const gateReason = !beforeCloseGate.open ? beforeCloseGate.reason : closeGate.reason;
        closeAt(candle.close, index, closeTime, `${gateReason}; cutoff inside bar—close-price approximation, intrabar sequence unavailable`, 'session', true);
        exited = true;
      } else {
        const decision = evaluatePaperExit(position, candle, index, evaluator);
        if (decision) {
          closeAt(decision.marketPrice, index, closeTime, decision.reason, decision.status);
          exited = true;
        }
      }
    }

    // Match the forward monitor's per-rule lock and no same-bar re-entry after an exit.
    if (!position && !exited && !sessionBoundary && closeGate.open) {
      const evaluation = evaluator.evaluate(ruleId, index);
      const signalKey = evaluation.signal ? `${evaluation.signal.timestamp}:${evaluation.signal.direction}` : '';
      if (evaluation.status === 'signal' && evaluation.signal && !consumedSignals.has(signalKey)) {
        const opened = openPaperPosition(evaluation.signal, rule.name, source, balance, { ...settings, maxOpenPositions: 1 });
        if (opened) {
          position = opened;
          consumedSignals.add(signalKey);
        }
      }
    }

    const unrealized = position ? markPaperPosition(position, candle.close).unrealizedPnl : 0;
    const markedEquity = balance + unrealized;
    equity.push({ time: closeTime, balance: markedEquity });
    peak = Math.max(peak, markedEquity);
    const drawdown = peak === 0 ? 0 : ((peak - markedEquity) / peak) * 100;
    maxDrawdown = Math.max(maxDrawdown, drawdown);
    result.barsProcessed += 1;
  }

  const lastCandle = candles[candles.length - 1];
  const unrealizedPnl = position ? markPaperPosition(position, lastCandle.close).unrealizedPnl : 0;
  const finalBalance = balance + unrealizedPnl;
  const wins = trades.filter((trade) => trade.pnl > 0);
  const losses = trades.filter((trade) => trade.pnl < 0);
  const grossProfit = wins.reduce((sum, trade) => sum + trade.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + trade.pnl, 0));
  const totalR = trades.reduce((sum, trade) => sum + trade.pnlR, 0);
  const netPnl = finalBalance - settings.startingBalance;

  return {
    ...result,
    status: 'ok',
    reason: null,
    trades,
    openPosition: position,
    openTrades: position ? 1 : 0,
    equity,
    realizedBalance: balance,
    finalBalance,
    realizedPnl: balance - settings.startingBalance,
    unrealizedPnl,
    netPnl,
    netReturn: settings.startingBalance === 0 ? 0 : netPnl / settings.startingBalance * 100,
    winRate: trades.length ? wins.length / trades.length * 100 : 0,
    profitFactor: grossLoss === 0 ? grossProfit > 0 ? Number.POSITIVE_INFINITY : 0 : grossProfit / grossLoss,
    maxDrawdown,
    expectancyR: trades.length ? totalR / trades.length : 0,
    totalTrades: trades.length,
  };
}

/** Independent tests, not a combined portfolio and not adjusted for multiple testing. */
export function runCatalogComparison(
  candles: Candle[],
  timeframe: RuleTimeframe,
  settings: PaperSettings,
  source: CatalogBacktestSource,
  ruleIds: number[],
  synchronized: SynchronizedSeries | null = null,
): CatalogBacktestResult[] {
  return ruleIds.map((ruleId) => runCatalogBacktest(candles, ruleId, timeframe, settings, source, synchronized));
}
