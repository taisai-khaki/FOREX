import { describe, expect, it } from 'vitest';
import type { MarketQuote } from '../types';
import {
  BiquoteEurusdProvider,
  getBiquoteFeedStatus,
  parseBiquoteCandles,
  parseBiquoteQuote,
} from './providers';

const start = Date.parse('2026-12-01T00:00:00Z');

function bars(count = 70) {
  return Array.from({ length: count }, (_, index) => {
    const open = 1.08 + index * 0.0001;
    const close = open + 0.00004;
    return {
      openTime: new Date(start + index * 3600000).toISOString(),
      open,
      high: Math.max(open, close) + 0.0002,
      low: Math.min(open, close) - 0.0002,
      close,
      volume: 0,
      tickVolume: 100 + index,
      isOpen: false,
    };
  });
}

function quote(overrides: Record<string, unknown> = {}) {
  return {
    symbol: 'EURUSD',
    bid: 1.0854,
    ask: 1.08546,
    mid: 1.08543,
    spread: 0.00006,
    timestamp: '2026-12-24T12:00:00Z',
    source: 'Test MT5 broker',
    marketState: 'open',
    stale: false,
    quoteAgeSeconds: 2,
    dayDiffPercent: 0.25,
    ...overrides,
  };
}

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

function marketQuote(overrides: Partial<MarketQuote> = {}): MarketQuote {
  return {
    symbol: 'EURUSD', mid: 1.08543, bid: 1.0854, ask: 1.08546, spread: 0.00006,
    timestamp: start, source: 'Test', marketState: 'open', stale: false,
    quoteAgeSeconds: 2, dayDiffPercent: 0.25, ...overrides,
  };
}

describe('Biquote EUR/USD provider', () => {
  it('bootstraps sorted closed candles, excludes the open bar, and uses tick volume', async () => {
    const closed = bars();
    const openBar = { ...closed[closed.length - 1], openTime: new Date(start + 70 * 3600000).toISOString(), isOpen: true };
    const requests: { url: string; signal?: AbortSignal }[] = [];
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requests.push({ url, signal: init?.signal ?? undefined });
      if (url.includes('/ohlc')) return response({ symbol: 'EURUSD', interval: '1h', bars: [...closed, openBar].reverse() });
      return response(quote());
    }) as typeof fetch;
    const provider = new BiquoteEurusdProvider(fetcher);
    const controller = new AbortController();
    const snapshot = await provider.getSnapshot('1h', 360, controller.signal);

    expect(snapshot.candles).toHaveLength(70);
    expect(snapshot.candles[0].time).toBe(start);
    expect(snapshot.candles[69].time).toBe(start + 69 * 3600000);
    expect(snapshot.candles.some((candle) => candle.time === start + 70 * 3600000)).toBe(false);
    expect(snapshot.candles[0].volume).toBe(100);
    expect(snapshot.quote.mid).toBe(1.08543);
    expect(snapshot.status).toBe('live');
    expect(requests[0].url).toContain('/EURUSD/ohlc?interval=1h&limit=360');
    expect(requests[1].url).toContain('/EURUSD?allowStale=true');
    expect(requests.every((request) => request.signal === controller.signal)).toBe(true);
  });

  it('refreshes a quote without downloading OHLC history', async () => {
    const requests: string[] = [];
    const fetcher = (async (input: RequestInfo | URL) => {
      const url = String(input);
      requests.push(url);
      return response(quote({ mid: 1.08544, bid: 1.08541, ask: 1.08547 }));
    }) as typeof fetch;
    const provider = new BiquoteEurusdProvider(fetcher);
    const tick = await provider.getQuote();
    expect(tick.quote.mid).toBe(1.08544);
    expect(tick.status).toBe('live');
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain('/EURUSD?allowStale=true');
    expect(requests[0]).not.toContain('/ohlc');
  });

  it('loads history without a tick request, verifies the interval, and retains backfilled flags', async () => {
    const closed = bars(70).map((bar, index) => index === 4 ? { ...bar, backfilled: true } : bar);
    const requests: string[] = [];
    const fetcher = (async (input: RequestInfo | URL) => {
      const url = String(input);
      requests.push(url);
      return response({ symbol: 'EURUSD', interval: '1h', bars: closed });
    }) as typeof fetch;
    const provider = new BiquoteEurusdProvider(fetcher);
    const history = await provider.getHistory('1h', 1000);
    expect(history.candles).toHaveLength(70);
    expect(history.backfilledCount).toBe(1);
    expect(history.candles[4].backfilled).toBe(true);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain('interval=1h&limit=1000');
    expect(() => parseBiquoteCandles({ symbol: 'EURUSD', interval: '4h', bars: closed }, 1000, '1h')).toThrow(/instead of 1h/);
    expect(() => parseBiquoteCandles({ symbol: 'EURUSD', interval: '1h', bars: closed.map((bar, index) => index === 0 ? { ...bar, backfilled: 'yes' } : bar) }, 1000)).toThrow(/backfilled/);
    await expect(provider.getHistory('2h')).rejects.toThrow(/does not supply H2/);
    expect(requests).toHaveLength(1);
  });

  it('derives live, closed, and stale states without hiding the last real candles', () => {
    expect(getBiquoteFeedStatus(marketQuote())).toBe('live');
    expect(getBiquoteFeedStatus(marketQuote({ marketState: 'closed' }))).toBe('closed');
    expect(getBiquoteFeedStatus(marketQuote({ marketState: 'closed', stale: true, quoteAgeSeconds: 5000 }))).toBe('closed');
    expect(getBiquoteFeedStatus(marketQuote({ stale: true }))).toBe('stale');
    expect(getBiquoteFeedStatus(marketQuote({ quoteAgeSeconds: 301 }))).toBe('stale');
  });

  it('rejects malformed quotes, OHLC ranges, and insufficient closed history', () => {
    expect(() => parseBiquoteQuote(quote({ quoteAgeSeconds: null }))).toThrow(/quoteAgeSeconds/);
    expect(() => parseBiquoteQuote(quote({ symbol: 'GBPUSD' }))).toThrow(/unexpected symbol/);
    expect(() => parseBiquoteQuote(quote({ spread: '0.00006' }))).toThrow(/spread/);
    expect(() => parseBiquoteQuote(quote({ mid: 2 }))).toThrow(/Invalid EUR\/USD quote/);
    expect(parseBiquoteQuote(quote({ spread: undefined })).spread).toBeCloseTo(0.00006);
    expect(() => parseBiquoteCandles({ symbol: 'EURUSD', bars: bars().map((bar, index) => index === 0 ? { ...bar, tickVolume: '100' } : bar) }, 360)).toThrow(/tickVolume/);
    const invalid = bars();
    invalid[0].high = 0.5;
    expect(() => parseBiquoteCandles({ symbol: 'EURUSD', bars: invalid }, 360)).toThrow(/OHLC candle/);
    expect(() => parseBiquoteCandles({ symbol: 'EURUSD', bars: bars(59) }, 360)).toThrow(/fewer than 60/);
  });

  it('loads a bounded public calendar range without requesting credentials', async () => {
    const requests: string[] = [];
    const fetcher = (async (input: RequestInfo | URL) => {
      requests.push(String(input));
      return response([{
        id: 'a:1', eventId: 'a:840', time: '2026-12-24T13:30:00Z', period: null,
        countryCode: 'US', currency: 'USD', name: 'Nonfarm Payrolls', importance: 'high',
        type: 'indicator', sector: 'jobs', unit: 'job', multiplier: 'thousands', digits: 0,
        actual: null, forecast: 44, previous: -6, revisedPrevious: null, revision: 0,
        timeMode: 'exact', sourceUrl: 'https://www.bls.gov/', source: 'biquote',
      }]);
    }) as typeof fetch;
    const provider = new BiquoteEurusdProvider(fetcher);
    const events = await provider.getCalendar(Date.parse('2026-12-23T00:00:00Z'), Date.parse('2026-12-25T00:00:00Z'));
    expect(events).toHaveLength(1);
    expect(events[0].forecast).toBe(44);
    expect(events[0].actual).toBeNull();
    const url = new URL(requests[0]);
    expect(url.pathname).toBe('/api/calendar');
    expect(url.searchParams.get('countries')).toBe('US,EU,GB');
    expect(url.searchParams.get('limit')).toBe('500');
    expect(requests[0]).not.toMatch(/key|token/i);
  });

  it('fails explicitly on provider HTTP errors so the app can activate demo fallback', async () => {
    const fetcher = (async (input: RequestInfo | URL) => String(input).includes('/ohlc')
      ? response({ error: 'unavailable' }, 503)
      : response(quote())) as typeof fetch;
    const provider = new BiquoteEurusdProvider(fetcher);
    await expect(provider.getSnapshot('1h')).rejects.toThrow(/HTTP 503/);
  });
});
