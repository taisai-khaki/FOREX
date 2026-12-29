import type { Direction } from '../types';
import type { RuleTimeframe } from './ruleCatalog';
import { PIP } from './ruleIndicators';
import type { CatalogEvaluator, CatalogSignal, ExitPositionView, RuleExitKind } from './ruleEngine';

export type PaperDataKind = 'biquote' | 'csv' | 'demo';
export type PaperPositionStatus = 'open' | 'stop' | 'target' | 'time' | 'mean' | 'opposite' | 'manual';
export type PaperAlarmKind = 'entry' | 'exit' | 'info' | 'warning';

export interface PaperSettings {
  startingBalance: number;
  riskPercent: number;
  maxOpenPositions: number;
  costPips: number;
  slippagePips: number;
}

export const DEFAULT_PAPER_SETTINGS: PaperSettings = {
  startingBalance: 10000,
  riskPercent: 0.5,
  maxOpenPositions: 3,
  costPips: 1,
  slippagePips: 0.2,
};

export interface PaperPosition extends ExitPositionView {
  id: string;
  ruleName: string;
  timeframe: RuleTimeframe;
  source: PaperDataKind;
  entryTime: number;
  signalEntry: number;
  units: number;
  riskAmount: number;
  costPips: number;
  slippagePips: number;
  approximation: boolean;
  status: PaperPositionStatus;
  exitTime: number | null;
  exitIndex: number | null;
  exitPrice: number | null;
  exitReason: string | null;
  pnl: number;
  pnlPips: number;
  pnlR: number;
  balanceAfter: number;
}

export interface PaperAlarm {
  id: string;
  kind: PaperAlarmKind;
  title: string;
  body: string;
  timestamp: number;
  read: boolean;
}

export interface PaperState {
  balance: number;
  realizedPnl: number;
  positions: PaperPosition[];
  closedPositions: PaperPosition[];
  alarms: PaperAlarm[];
}

export interface PaperExitDecision {
  marketPrice: number;
  reason: string;
  status: Exclude<PaperPositionStatus, 'open'>;
}

export interface PaperMark {
  markPrice: number;
  liquidationPrice: number;
  unrealizedPnl: number;
  unrealizedPips: number;
  unrealizedR: number;
}

export const emptyPaperState = (startingBalance = DEFAULT_PAPER_SETTINGS.startingBalance): PaperState => ({
  balance: startingBalance,
  realizedPnl: 0,
  positions: [],
  closedPositions: [],
  alarms: [],
});

export function paperDirectionSign(direction: Direction): number {
  return direction === 'BUY' ? 1 : -1;
}

export function paperPositionId(signal: CatalogSignal): string {
  return `${signal.ruleId}-${signal.timeframe}-${signal.timestamp}-${signal.entryIndex}-${signal.direction}`;
}

/** All fills are simulated mid-price fills, never broker executions. */
export function openPaperPosition(
  signal: CatalogSignal,
  ruleName: string,
  source: PaperDataKind,
  balance: number,
  settings: PaperSettings,
): PaperPosition | null {
  if (balance <= 0 || settings.riskPercent <= 0 || settings.maxOpenPositions <= 0) return null;
  const sign = paperDirectionSign(signal.direction);
  const entry = signal.entry + sign * settings.slippagePips * PIP;
  const stopDistance = Math.abs(entry - signal.stopLoss);
  if (!Number.isFinite(entry) || !Number.isFinite(stopDistance) || stopDistance <= 0) return null;
  if (signal.direction === 'BUY' ? signal.stopLoss >= entry : signal.stopLoss <= entry) return null;
  const riskAmount = balance * (settings.riskPercent / 100);
  const units = riskAmount / stopDistance;
  if (!Number.isFinite(units) || units <= 0) return null;
  const target = signal.takeProfit !== null && (signal.direction === 'BUY' ? signal.takeProfit > entry : signal.takeProfit < entry)
    ? signal.takeProfit
    : null;
  return {
    id: paperPositionId(signal),
    ruleId: signal.ruleId,
    ruleName,
    direction: signal.direction,
    timeframe: signal.timeframe,
    source,
    entryTime: signal.timestamp,
    entryIndex: signal.entryIndex,
    entry,
    signalEntry: signal.entry,
    stopLoss: signal.stopLoss,
    takeProfit: target,
    maxBars: signal.maxBars,
    exitKind: signal.exitKind,
    centerPrice: signal.centerPrice,
    oppositeSignal: signal.oppositeSignal,
    units,
    riskAmount,
    costPips: settings.costPips,
    slippagePips: settings.slippagePips,
    approximation: signal.approximation,
    status: 'open',
    exitTime: null,
    exitIndex: null,
    exitPrice: null,
    exitReason: null,
    pnl: 0,
    pnlPips: 0,
    pnlR: 0,
    balanceAfter: balance,
  };
}

export function markPaperPosition(position: PaperPosition, markPrice: number): PaperMark {
  const sign = paperDirectionSign(position.direction);
  const liquidationPrice = markPrice - sign * position.slippagePips * PIP;
  const grossPnl = sign * (liquidationPrice - position.entry) * position.units;
  const pipValue = 10 * (position.units / 100000);
  const estimatedCost = position.costPips * pipValue;
  const unrealizedPnl = grossPnl - estimatedCost;
  const unrealizedPips = sign * (liquidationPrice - position.entry) / PIP - position.costPips;
  return {
    markPrice,
    liquidationPrice,
    unrealizedPnl,
    unrealizedPips,
    unrealizedR: position.riskAmount === 0 ? 0 : unrealizedPnl / position.riskAmount,
  };
}

export function closePaperPosition(
  position: PaperPosition,
  marketPrice: number,
  exitIndex: number,
  exitTime: number,
  decision: Pick<PaperExitDecision, 'reason' | 'status'>,
  balance: number,
): { position: PaperPosition; balance: number } {
  const sign = paperDirectionSign(position.direction);
  const exitPrice = marketPrice - sign * position.slippagePips * PIP;
  const grossPnl = sign * (exitPrice - position.entry) * position.units;
  const pipValue = 10 * (position.units / 100000);
  const cost = position.costPips * pipValue;
  const pnl = grossPnl - cost;
  const pnlPips = sign * (exitPrice - position.entry) / PIP - position.costPips;
  const nextBalance = balance + pnl;
  return {
    balance: nextBalance,
    position: {
      ...position,
      status: decision.status,
      exitTime,
      exitIndex,
      exitPrice,
      exitReason: decision.reason,
      pnl,
      pnlPips,
      pnlR: position.riskAmount === 0 ? 0 : pnl / position.riskAmount,
      balanceAfter: nextBalance,
    },
  };
}

function gapAwarePrice(position: PaperPosition, candle: { open: number }, level: number, kind: 'stop' | 'target'): number {
  if (kind === 'stop') {
    return position.direction === 'BUY'
      ? candle.open <= level ? candle.open : level
      : candle.open >= level ? candle.open : level;
  }
  return position.direction === 'BUY'
    ? candle.open >= level ? candle.open : level
    : candle.open <= level ? candle.open : level;
}

/** Evaluate exits only on bars after entry; ambiguous stop/target bars resolve to stop. */
export function evaluatePaperExit(
  position: PaperPosition,
  candle: { open: number; high: number; low: number; close: number; time: number },
  index: number,
  evaluator: CatalogEvaluator,
): PaperExitDecision | null {
  if (index <= position.entryIndex) return null;
  const stopHit = position.direction === 'BUY' ? candle.low <= position.stopLoss : candle.high >= position.stopLoss;
  const targetHit = position.takeProfit !== null && (position.direction === 'BUY' ? candle.high >= position.takeProfit : candle.low <= position.takeProfit);
  if (stopHit || targetHit) {
    const useStop = stopHit;
    const level = useStop ? position.stopLoss : position.takeProfit!;
    return {
      marketPrice: gapAwarePrice(position, candle, level, useStop ? 'stop' : 'target'),
      reason: useStop ? 'Stop hit (same-bar conflicts resolve to stop)' : 'Target hit',
      status: useStop ? 'stop' : 'target',
    };
  }
  if (position.centerPrice !== null) {
    const centerHit = position.direction === 'BUY' ? candle.low <= position.centerPrice : candle.high >= position.centerPrice;
    if (centerHit) {
      return {
        marketPrice: gapAwarePrice(position, candle, position.centerPrice, 'target'),
        reason: 'Mean/centre exit',
        status: 'mean',
      };
    }
  }
  const customReason = evaluator.customExit(position, index);
  if (customReason) return { marketPrice: candle.close, reason: customReason, status: 'opposite' };
  if (position.maxBars !== null && index - position.entryIndex >= position.maxBars) {
    return { marketPrice: candle.close, reason: `Time exit after ${position.maxBars} bars`, status: 'time' };
  }
  return null;
}

export function closeManually(position: PaperPosition, marketPrice: number, index: number, time: number, balance: number) {
  return closePaperPosition(position, marketPrice, index, time, { reason: 'Closed manually from the paper lab', status: 'manual' }, balance);
}

export interface PaperMetrics {
  realizedPnl: number;
  unrealizedPnl: number;
  equity: number;
  netPnl: number;
  closedTrades: number;
  openTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  profitFactor: number;
  expectancyR: number;
}

export function getPaperMetrics(state: PaperState, markPrice?: number): PaperMetrics {
  const marks = markPrice === undefined ? [] : state.positions.map((position) => markPaperPosition(position, markPrice));
  const unrealizedPnl = marks.reduce((sum, mark) => sum + mark.unrealizedPnl, 0);
  const wins = state.closedPositions.filter((position) => position.pnl > 0);
  const losses = state.closedPositions.filter((position) => position.pnl < 0);
  const grossProfit = wins.reduce((sum, position) => sum + position.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((sum, position) => sum + position.pnl, 0));
  const totalR = state.closedPositions.reduce((sum, position) => sum + position.pnlR, 0);
  return {
    realizedPnl: state.realizedPnl,
    unrealizedPnl,
    equity: state.balance + unrealizedPnl,
    netPnl: state.realizedPnl + unrealizedPnl,
    closedTrades: state.closedPositions.length,
    openTrades: state.positions.length,
    wins: wins.length,
    losses: losses.length,
    winRate: state.closedPositions.length ? wins.length / state.closedPositions.length * 100 : 0,
    profitFactor: grossLoss === 0 ? grossProfit > 0 ? Number.POSITIVE_INFINITY : 0 : grossProfit / grossLoss,
    expectancyR: state.closedPositions.length ? totalR / state.closedPositions.length : 0,
  };
}

export interface PaperSessionGate {
  open: boolean;
  reason: string;
}

const newYorkClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * The guide's executable session convention: 17:00 New York reopening and a
 * 16:55 cutoff. An earlier broker-specific close cannot be inferred and is not modeled.
 */
export function getPaperSessionGate(timestamp: number): PaperSessionGate {
  try {
    const parts = Object.fromEntries(newYorkClock.formatToParts(timestamp).map((part) => [part.type, part.value]));
    const day = ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>)[parts.weekday];
    const minutes = Number(parts.hour) * 60 + Number(parts.minute);
    if (!Number.isFinite(day) || !Number.isFinite(minutes)) return { open: false, reason: 'Session clock could not be validated' };
    if (day === 6 || day === 0 && minutes < 17 * 60 || day === 5 && minutes >= 16 * 60 + 55) {
      return { open: false, reason: 'Weekend / Friday session cutoff (16:55 New York)' };
    }
    if (minutes >= 16 * 60 + 55 && minutes < 17 * 60) {
      return { open: false, reason: 'Daily session cutoff (16:55–17:00 New York)' };
    }
    return { open: true, reason: 'Inside the guide’s New York FX session' };
  } catch {
    return { open: false, reason: 'Invalid session timestamp' };
  }
}

export function validatePaperSettings(settings: PaperSettings): string | null {
  if (!Number.isFinite(settings.startingBalance) || settings.startingBalance <= 0) return 'Starting balance must be positive.';
  if (!Number.isFinite(settings.riskPercent) || settings.riskPercent <= 0 || settings.riskPercent > 5) return 'Paper risk per trade must be between 0 and 5%.';
  if (!Number.isInteger(settings.maxOpenPositions) || settings.maxOpenPositions < 1 || settings.maxOpenPositions > 10) return 'Open-position limit must be a whole number from 1 to 10.';
  if (!Number.isFinite(settings.costPips) || settings.costPips < 0 || settings.costPips > 20) return 'Round-trip cost must be between 0 and 20 pips.';
  if (!Number.isFinite(settings.slippagePips) || settings.slippagePips < 0 || settings.slippagePips > 10) return 'Slippage must be between 0 and 10 pips per fill.';
  return null;
}

// Keep the exit-kind import part of the public research type surface.
export type PaperExitKind = RuleExitKind;
