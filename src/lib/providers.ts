import type { Candle, FeedStatus, MarketQuote, Pair, Timeframe } from '../types';
import { parseBiquoteCalendar, type EconomicCalendarEvent } from './economicCalendar';
import { generateMarket } from './market';

/** Adapter boundary for an authenticated market-data backend. Keep private credentials server-side. */
export interface MarketDataProvider {
  readonly id: string;
  readonly label: string;
  readonly isLive: boolean;
  getCandles(pair: Pair, timeframe: Timeframe, limit: number): Promise<Candle[]>;
}

export class DemoMarketProvider implements MarketDataProvider {
  readonly id = 'demo';
  readonly label = 'Pipwise demo feed';
  readonly isLive = false;

  async getCandles(pair: Pair, timeframe: Timeframe, limit: number): Promise<Candle[]> {
    return generateMarket(pair, timeframe, limit);
  }
}

export interface BiquoteSnapshot {
  candles: Candle[];
  quote: MarketQuote;
  status: Extract<FeedStatus, 'live' | 'closed' | 'stale'>;
  source: string;
}

export interface BiquoteHistory {
  candles: Candle[];
  interval: Timeframe;
  backfilledCount: number;
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Invalid ${label} received from Biquote.`);
  }
  return value as Record<string, unknown>;
}

function numberField(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Invalid ${key} received from Biquote.`);
  return value;
}

function stringField(record: Record<string, unknown>, key: string): string {
  if (typeof record[key] !== 'string' || !record[key]) throw new Error(`Invalid ${key} received from Biquote.`);
  return record[key] as string;
}

export function parseBiquoteQuote(payload: unknown): MarketQuote {
  const root = asRecord(payload, 'quote');
  if (root.symbol !== 'EURUSD') throw new Error('Biquote returned an unexpected symbol.');
  const bid = numberField(root, 'bid');
  const ask = numberField(root, 'ask');
  const mid = numberField(root, 'mid');
  const timestamp = Date.parse(stringField(root, 'timestamp'));
  const quoteAgeSeconds = numberField(root, 'quoteAgeSeconds');
  if (![bid, ask, mid].every((value) => value > 0) || ask < bid || mid < bid || mid > ask || !Number.isFinite(timestamp) || quoteAgeSeconds < 0) {
    throw new Error('Invalid EUR/USD quote received from Biquote.');
  }
  if (typeof root.stale !== 'boolean') throw new Error('Missing quote freshness received from Biquote.');
  const spread = root.spread === undefined ? ask - bid : numberField(root, 'spread');
  if (spread < 0) throw new Error('Invalid spread received from Biquote.');
  return {
    symbol: 'EURUSD',
    bid,
    ask,
    mid,
    spread,
    timestamp,
    source: typeof root.source === 'string' && root.source ? root.source : 'Unknown MT5 source',
    marketState: stringField(root, 'marketState'),
    stale: root.stale,
    quoteAgeSeconds,
    dayDiffPercent: numberField(root, 'dayDiffPercent'),
  };
}

export function parseBiquoteCandles(payload: unknown, limit: number, expectedInterval?: Timeframe): Candle[] {
  const root = asRecord(payload, 'OHLC response');
  if (root.symbol !== 'EURUSD' || !Array.isArray(root.bars)) throw new Error('Invalid EUR/USD OHLC response received from Biquote.');
  if (expectedInterval && root.interval !== expectedInterval) throw new Error(`Biquote returned interval ${String(root.interval)} instead of ${expectedInterval}.`);
  const candles = new Map<number, Candle>();

  for (const value of root.bars) {
    const bar = asRecord(value, 'candle');
    if (typeof bar.isOpen !== 'boolean') throw new Error('Missing candle state received from Biquote.');
    if (bar.backfilled !== undefined && typeof bar.backfilled !== 'boolean') throw new Error('Invalid backfilled flag received from Biquote.');
    if (bar.isOpen) continue;
    const time = Date.parse(stringField(bar, 'openTime'));
    const open = numberField(bar, 'open');
    const high = numberField(bar, 'high');
    const low = numberField(bar, 'low');
    const close = numberField(bar, 'close');
    const volume = bar.tickVolume !== undefined
      ? numberField(bar, 'tickVolume')
      : bar.volume !== undefined ? numberField(bar, 'volume') : 0;
    if (!Number.isFinite(time) || ![open, high, low, close].every((item) => Number.isFinite(item) && item > 0)
      || high < Math.max(open, close) || low > Math.min(open, close) || !Number.isFinite(volume) || volume < 0) {
      throw new Error('Invalid OHLC candle received from Biquote.');
    }
    candles.set(time, { time, open, high, low, close, volume, ...(bar.backfilled === true ? { backfilled: true } : {}) });
  }

  const sorted = [...candles.values()].sort((a, b) => a.time - b.time);
  if (sorted.length < 60) throw new Error('Biquote returned fewer than 60 closed EUR/USD candles.');
  return sorted.slice(-Math.max(60, Math.floor(limit)));
}

export function getBiquoteFeedStatus(quote: MarketQuote): Extract<FeedStatus, 'live' | 'closed' | 'stale'> {
  if (quote.marketState.trim().toLowerCase() !== 'open') return 'closed';
  if (quote.stale || quote.quoteAgeSeconds > 300) return 'stale';
  return 'live';
}

/**
 * Public, browser-direct EUR/USD feed. No credentials are stored or requested.
 * Quotes are indicative MT5/CFD mid prices, not executable or exchange-official prices.
 */
export class BiquoteEurusdProvider implements MarketDataProvider {
  readonly id = 'biquote';
  readonly label = 'Biquote · indicative MT5/CFD';
  readonly isLive = true;

  constructor(
    private readonly fetcher: typeof fetch = globalThis.fetch.bind(globalThis),
    private readonly apiRoot = 'https://biquote.io/api',
  ) {}

  async getHistory(timeframe: Timeframe, limit = 1000, signal?: AbortSignal): Promise<BiquoteHistory> {
    if (timeframe === '2h') throw new Error('Biquote does not supply H2 candles. Import a validated H2 series or choose a supported interval.');
    const boundedLimit = Math.min(1000, Math.max(60, Math.floor(limit)));
    const url = `${this.apiRoot}/EURUSD/ohlc?interval=${encodeURIComponent(timeframe)}&limit=${boundedLimit}`;
    const response = await this.fetcher(url, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Biquote OHLC request failed with HTTP ${response.status}.`);
    const payload = await response.json() as unknown;
    const candles = parseBiquoteCandles(payload, boundedLimit, timeframe);
    return { candles, interval: timeframe, backfilledCount: candles.filter((candle) => candle.backfilled).length };
  }

  async getCalendar(
    from: number,
    to: number,
    countries: string[] = ['US', 'EU', 'GB'],
    signal?: AbortSignal,
  ): Promise<EconomicCalendarEvent[]> {
    if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to || !countries.length) {
      throw new Error('A valid calendar range and at least one country are required.');
    }
    const query = new URLSearchParams({
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
      countries: countries.join(','),
      limit: '500',
    });
    const response = await this.fetcher(`${this.apiRoot}/calendar?${query.toString()}`, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Biquote calendar request failed with HTTP ${response.status}.`);
    const events = parseBiquoteCalendar(await response.json() as unknown);
    if (events.length >= 500) throw new Error('Biquote returned a truncated calendar window; calendar-dependent alerts are blocked until a narrower response is available.');
    return events;
  }

  async getQuote(signal?: AbortSignal): Promise<Omit<BiquoteSnapshot, 'candles'>> {
    const tickUrl = `${this.apiRoot}/EURUSD?allowStale=true`;
    const response = await this.fetcher(tickUrl, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Biquote tick request failed with HTTP ${response.status}.`);
    const payload = await response.json() as unknown;
    const quote = parseBiquoteQuote(payload);
    return { quote, status: getBiquoteFeedStatus(quote), source: quote.source };
  }

  async getSnapshot(timeframe: Timeframe, limit = 360, signal?: AbortSignal): Promise<BiquoteSnapshot> {
    const boundedLimit = Math.min(360, Math.max(60, Math.floor(limit)));
    const [history, tick] = await Promise.all([
      this.getHistory(timeframe, boundedLimit, signal),
      this.getQuote(signal),
    ]);
    return { candles: history.candles, ...tick };
  }

  async getCandles(pair: Pair, timeframe: Timeframe, limit: number): Promise<Candle[]> {
    if (pair !== 'EUR/USD') throw new Error('The public Biquote adapter is configured for EUR/USD only.');
    return (await this.getHistory(timeframe, limit)).candles;
  }
}
