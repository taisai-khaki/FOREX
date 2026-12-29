import { PAIRS, type Candle, type Pair, type Timeframe } from '../types';
import { timeframeSeconds } from './format';

interface MarketConfig {
  base: number;
  volatility: number;
  drift: number;
  recentDrift: number;
  seed: number;
  phase: number;
}

export const MARKET_CONFIG: Record<Pair, MarketConfig> = {
  'EUR/USD': { base: 1.08426, volatility: 0.00062, drift: 0.000002, recentDrift: 0.00007, seed: 17, phase: 0.4 },
};

const timeframeFactor: Record<Timeframe, number> = {
  '1m': 0.12,
  '5m': 0.28,
  '15m': 0.58,
  '30m': 0.78,
  '1h': 1,
  '2h': 1.25,
  '4h': 1.55,
  '1d': 2.1,
};

const timeframeSeedOffset: Record<Timeframe, number> = {
  '15m': 0,
  '1h': 101,
  '4h': 202,
  '1d': 303,
  '1m': 404,
  '5m': 505,
  '30m': 606,
  '2h': 707,
};

function mulberry32(seed: number) {
  return () => {
    let value = (seed += 0x6d2b79f5);
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic OHLC data for product demonstration and strategy testing. Not live market data. */
export function generateMarket(
  pair: Pair,
  timeframe: Timeframe,
  count = 360,
  endTime = Date.now(),
): Candle[] {
  if (!Number.isInteger(count) || count < 1) throw new Error('Demo candle count must be a positive integer.');
  const config = MARKET_CONFIG[pair];
  const factor = timeframeFactor[timeframe];
  const random = mulberry32(config.seed + timeframeSeedOffset[timeframe]);
  const volatility = config.volatility * factor;
  const raw: Candle[] = [];
  let previousClose = config.base;
  const seconds = timeframeSeconds(timeframe);
  const intervalMs = seconds * 1000;
  // The latest generated bar is already closed at endTime; never treat the open bar as confirmed.
  const alignedEnd = Math.floor(endTime / intervalMs) * intervalMs - intervalMs;
  const total = Math.max(count, 360);

  for (let i = 0; i < total; i += 1) {
    const open = previousClose;
    const cycle = Math.sin(i / 19 + config.phase) - Math.sin((i - 1) / 19 + config.phase);
    const regime = Math.sin(i / 67 + config.phase) * volatility * 0.08;
    const endingTrend = i >= 300 && i < 480 ? config.recentDrift * factor : 0;
    const shock = (random() - 0.5) * volatility * 1.35;
    const change = config.drift * factor + cycle * volatility * 0.3 + regime + endingTrend + shock;
    const close = open + change;
    const wick = volatility * (0.15 + random() * 0.5);
    const high = Math.max(open, close) + wick * random();
    const low = Math.min(open, close) - wick * random();
    const volume = Math.round(900 + random() * 1800 + (Math.abs(change) / volatility) * 420);
    raw.push({ time: 0, open, high, low, close, volume });
    previousClose = close;
  }

  // A fixed reference keeps every existing candle unchanged when a new bar is appended.
  const normalization = config.base / raw[359].close;
  return raw.slice(0, count).map((candle, index) => ({
    time: alignedEnd - (count - 1 - index) * intervalMs,
    open: candle.open * normalization,
    high: candle.high * normalization,
    low: candle.low * normalization,
    close: candle.close * normalization,
    volume: candle.volume,
  }));
}

export function getPairChange(candles: Candle[], lookback = 24): number {
  if (candles.length < 2) return 0;
  const previous = candles[Math.max(0, candles.length - 1 - lookback)].close;
  return ((candles[candles.length - 1].close - previous) / previous) * 100;
}

export function parseCandleCsv(text: string): Candle[] {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 3) throw new Error('Add a header and at least two candle rows.');
  const headers = lines[0].split(',').map((header) => header.trim().toLowerCase());
  const required = ['time', 'open', 'high', 'low', 'close'];
  const missing = required.filter((header) => !headers.includes(header));
  if (missing.length) throw new Error(`Missing required column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`);

  const candles = lines.slice(1).map((line, index): Candle => {
    const values = line.split(',').map((value) => value.trim());
    const row = Object.fromEntries(headers.map((header, i) => [header, values[i]]));
    const rawTime = Number(row.time);
    const parsedTime = Number.isFinite(rawTime)
      ? rawTime < 10_000_000_000 ? rawTime * 1000 : rawTime
      : Date.parse(row.time);
    const candle = {
      time: parsedTime,
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      volume: Number(row.volume ?? 0),
    };
    const ohlc = [candle.open, candle.high, candle.low, candle.close];
    if (!Number.isFinite(candle.time) || !ohlc.every((value) => Number.isFinite(value)) || !Number.isFinite(candle.volume) || candle.volume < 0) {
      throw new Error(`Invalid number, volume, or timestamp on row ${index + 2}.`);
    }
    if (ohlc.some((value) => value <= 0) || candle.high < Math.max(candle.open, candle.close) || candle.low > Math.min(candle.open, candle.close)) {
      throw new Error(`Invalid OHLC range on row ${index + 2}.`);
    }
    return candle;
  });

  candles.sort((a, b) => a.time - b.time);
  if (candles.length < 60) throw new Error('At least 60 candles are needed for the default strategy; custom slow periods may require more.');
  return candles;
}

export function createCsvTemplate(): string {
  const rows = generateMarket('EUR/USD', '1h', 360).map((candle) => [
    new Date(candle.time).toISOString(),
    candle.open.toFixed(5),
    candle.high.toFixed(5),
    candle.low.toFixed(5),
    candle.close.toFixed(5),
    candle.volume,
  ].join(','));
  return `time,open,high,low,close,volume\n${rows.join('\n')}`;
}

export function isPair(value: string): value is Pair {
  return PAIRS.includes(value as Pair);
}
