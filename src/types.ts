export const PAIRS = ['EUR/USD'] as const;
export type Pair = (typeof PAIRS)[number];
export const TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '2h', '4h', '1d'] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];
export type Direction = 'BUY' | 'SELL';
export type DataKind = 'biquote' | 'csv' | 'demo';
export type View = 'overview' | 'signals' | 'live' | 'backtest' | 'strategy' | 'paper' | 'data';

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** Present only when the upstream provider explicitly marks a replayed/backfilled bar. */
  backfilled?: boolean;
}

export interface StrategyConfig {
  name: string;
  fastEma: number;
  slowEma: number;
  rsiPeriod: number;
  rsiBuy: number;
  rsiSell: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  atrPeriod: number;
  stopAtr: number;
  rewardRisk: number;
  minConfidence: number;
  riskPercent: number;
  direction: 'BOTH' | 'BUY' | 'SELL';
}

export interface IndicatorPoint {
  emaFast: number;
  emaSlow: number;
  rsi: number;
  macd: number;
  macdSignal: number;
  macdHistogram: number;
  atr: number;
}

export interface Signal {
  id: string;
  pair: Pair;
  timeframe: Timeframe;
  direction: Direction;
  timestamp: number;
  entryIndex: number;
  entry: number;
  stopLoss: number;
  takeProfit: number;
  confidence: number;
  rewardRisk: number;
  reasons: string[];
  indicators: IndicatorPoint;
}

export type TradeStatus = 'active' | 'target';

export interface Trade {
  signal: Signal;
  status: TradeStatus;
  /** For active trades these three fields are the latest mark, not an exit. */
  exitIndex: number;
  exitTime: number;
  exitPrice: number;
  pnlR: number;
  pnl: number;
  balanceAfter: number;
}

export interface BacktestResult {
  trades: Trade[];
  equity: { time: number; balance: number }[];
  initialBalance: number;
  finalBalance: number;
  netReturn: number;
  winRate: number;
  profitFactor: number;
  maxDrawdown: number;
  expectancyR: number;
  totalTrades: number;
}

export interface MarketAnalysis {
  signal: Signal | null;
  latest: IndicatorPoint;
  previous: IndicatorPoint;
  bias: Direction | 'NEUTRAL';
}

export interface MarketQuote {
  symbol: 'EURUSD';
  mid: number;
  bid: number;
  ask: number;
  spread: number;
  timestamp: number;
  source: string;
  marketState: string;
  stale: boolean;
  quoteAgeSeconds: number;
  dayDiffPercent: number;
}

export type FeedStatus = 'connecting' | 'refreshing' | 'live' | 'closed' | 'stale' | 'fallback';

export interface FeedState {
  status: FeedStatus;
  candles: Candle[] | null;
  quote: MarketQuote | null;
  updatedAt: number | null;
  message: string;
  source: string | null;
}

export type SignalCenterDataKind = DataKind | 'mixed' | 'unavailable';
export type SignalCenterFrameStatus = FeedStatus | 'ready' | 'error' | 'blocked' | 'unavailable';
export type SignalCenterCoverageStatus = 'connecting' | 'warming' | 'no-setup' | 'ready' | 'stale' | 'unavailable' | 'blocked';

/** Raw loaded history for one Signal center interval. No fallback is implied by this type. */
export interface SignalCenterSeries {
  timeframe: Timeframe;
  candles: Candle[] | null;
  status: SignalCenterFrameStatus;
  dataKind: DataKind | null;
  availableBars: number;
  message: string;
}

export interface SignalCenterTimeframeView {
  timeframe: Timeframe;
  status: SignalCenterFrameStatus;
  coverage: SignalCenterCoverageStatus;
  dataKind: DataKind | null;
  availableBars: number;
  requiredBars: number;
  message: string;
}
