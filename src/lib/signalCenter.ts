import type {
  Candle,
  DataKind,
  Pair,
  Signal,
  SignalCenterDataKind,
  SignalCenterFrameStatus,
  SignalCenterSeries,
  SignalCenterTimeframeView,
  StrategyConfig,
  Timeframe,
  Trade,
} from '../types';
import { TIMEFRAMES } from '../types';
import { buildSignalHistory } from './detectorHistory';
import { analyzeMarket } from './signals';

/** Biquote-backed intervals scanned by the original detector. H2 remains a separate CSV-only case. */
export const SIGNAL_CENTER_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '4h', '1d'] as const satisfies readonly Timeframe[];

/** The selected interval is already owned by useEurusdFeed; do not download it twice. */
export function signalCenterRequestTimeframes(selectedTimeframe: Timeframe): Timeframe[] {
  return SIGNAL_CENTER_TIMEFRAMES.filter((timeframe) => timeframe !== selectedTimeframe);
}

export interface SignalCenterSnapshot {
  liveSignals: Signal[];
  trades: Trade[];
  frames: SignalCenterTimeframeView[];
  dataKinds: Partial<Record<Timeframe, DataKind>>;
  dataKind: SignalCenterDataKind;
}

/**
 * Minimum closed bars for a latest-bar detection, including the previous MACD
 * histogram used by detectSignal. This is deliberately strategy-dependent.
 */
export function requiredSignalCenterBars(strategy: StrategyConfig): number {
  return Math.max(
    2,
    strategy.slowEma,
    strategy.macdSlow + strategy.macdSignal,
    strategy.rsiPeriod + 1,
    strategy.atrPeriod + 1,
  );
}

function emptyFrame(timeframe: Timeframe): SignalCenterSeries {
  return {
    timeframe,
    candles: null,
    status: 'connecting',
    dataKind: null,
    availableBars: 0,
    message: 'Waiting for validated history; no demo is substituted.',
  };
}

function isUnavailableStatus(status: SignalCenterFrameStatus): boolean {
  return status === 'blocked' || status === 'unavailable' || status === 'error';
}

function coverageFor(
  state: SignalCenterSeries,
  requiredBars: number,
  hasCurrentSetup: boolean,
): SignalCenterTimeframeView['coverage'] {
  const availableBars = state.candles?.length ?? 0;
  if (state.status === 'blocked') return 'blocked';
  if (!availableBars || !state.dataKind) {
    return state.status === 'connecting' || state.status === 'refreshing' ? 'connecting' : 'unavailable';
  }
  if (state.status === 'unavailable') return 'unavailable';
  if (state.status === 'stale' || state.status === 'fallback' || state.status === 'error') return 'stale';
  if (state.status === 'connecting') return 'connecting';
  if (availableBars < requiredBars) return 'warming';
  if (isUnavailableStatus(state.status)) return 'unavailable';
  return hasCurrentSetup ? 'ready' : 'no-setup';
}

function coverageMessage(state: SignalCenterSeries, coverage: SignalCenterTimeframeView['coverage'], requiredBars: number): string {
  const availableBars = state.candles?.length ?? 0;
  if (coverage === 'no-setup') return `${state.message} No setup at the latest closed candle passes every rule.`;
  if (coverage === 'ready') return `${state.message} The latest closed candle has a qualifying setup.`;
  if (coverage === 'warming') return `${state.message} Warming up: ${availableBars} validated bars are available; this strategy needs at least ${requiredBars}.`;
  return state.message;
}

/**
 * Build an independent original-detector snapshot. It never creates candles and
 * never promotes stale history to a current setup. Historical rows from retained
 * real stale bars remain available, but their coverage is explicitly stale.
 */
export function buildSignalCenterSnapshot(
  series: Partial<Record<Timeframe, SignalCenterSeries>>,
  strategy: StrategyConfig,
  pair: Pair,
): SignalCenterSnapshot {
  const requiredBars = requiredSignalCenterBars(strategy);
  const liveSignals: Signal[] = [];
  const trades: Trade[] = [];
  const frames: SignalCenterTimeframeView[] = [];
  const dataKinds: Partial<Record<Timeframe, DataKind>> = {};

  for (const timeframe of TIMEFRAMES) {
    const state = series[timeframe] ?? emptyFrame(timeframe);
    const candles = state.candles ?? [];
    const hasSourceHistory = candles.length > 0 && state.dataKind !== null && state.status !== 'blocked' && state.status !== 'unavailable';
    const enoughBars = candles.length >= requiredBars;
    const historyUsable = hasSourceHistory && enoughBars && state.status !== 'error' && state.status !== 'connecting';
    const currentUsable = historyUsable && state.status !== 'stale' && state.status !== 'fallback';
    const analysis = historyUsable ? analyzeMarket(candles, strategy, pair, timeframe) : null;
    const currentSignal = currentUsable ? analysis?.signal ?? null : null;

    if (historyUsable) trades.push(...buildSignalHistory(candles, strategy, pair, timeframe));
    if (currentSignal) liveSignals.push(currentSignal);
    if (state.dataKind) dataKinds[timeframe] = state.dataKind;

    const coverage = coverageFor(state, requiredBars, Boolean(currentSignal));
    frames.push({
      timeframe,
      status: state.status,
      coverage,
      dataKind: state.dataKind,
      availableBars: candles.length,
      requiredBars,
      message: coverageMessage(state, coverage, requiredBars),
    });
  }

  liveSignals.sort((a, b) => b.timestamp - a.timestamp);
  trades.sort((a, b) => b.signal.timestamp - a.signal.timestamp);
  const kinds = [...new Set(Object.values(dataKinds))];
  const dataKind: SignalCenterDataKind = kinds.length === 0 ? 'unavailable' : kinds.length === 1 ? kinds[0] : 'mixed';
  return { liveSignals, trades, frames, dataKinds, dataKind };
}

/** A small guard for callers constructing frames from provider responses. */
export function hasUsableSignalCenterCandles(candles: Candle[] | null, strategy: StrategyConfig): boolean {
  return Boolean(candles && candles.length >= requiredSignalCenterBars(strategy));
}
