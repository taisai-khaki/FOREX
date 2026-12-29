import { describe, expect, it } from 'vitest';
import type { Candle, FeedState } from '../types';
import { expireStaleFeed, mergeCandleHistory, PUBLIC_HISTORY_REFRESH_MS, PUBLIC_QUOTE_REFRESH_MS } from './useEurusdFeed';

function feed(status: FeedState['status']): FeedState {
  return {
    status,
    candles: [],
    quote: {
      symbol: 'EURUSD', mid: 1.08, bid: 1.07, ask: 1.09, spread: 0.02,
      timestamp: 1000, source: 'Test', marketState: status === 'closed' ? 'closed' : 'open',
      stale: false, quoteAgeSeconds: 2, dayDiffPercent: 0,
    },
    updatedAt: 1000,
    message: 'test',
    source: 'Test',
  };
}

describe('client-side refresh schedule', () => {
  it('polls price every second while retaining the slower closed-candle refresh', () => {
    expect(PUBLIC_QUOTE_REFRESH_MS).toBe(1000);
    expect(PUBLIC_HISTORY_REFRESH_MS).toBe(30000);
    expect(PUBLIC_HISTORY_REFRESH_MS / PUBLIC_QUOTE_REFRESH_MS).toBe(30);
  });
});

describe('client-side feed history', () => {
  it('retains rolling-window history and replaces corrections by timestamp', () => {
    const candle = (time: number, close: number): Candle => ({ time, open: close, high: close + 1, low: close - 1, close, volume: 1 });
    const merged = mergeCandleHistory([candle(1, 10), candle(2, 11), candle(3, 12)], [candle(3, 12.5), candle(4, 13)]);
    expect(merged.map((item) => item.time)).toEqual([1, 2, 3, 4]);
    expect(merged[2].close).toBe(12.5);
    expect(merged[0]).toEqual(candle(1, 10));
  });
});

describe('client-side feed freshness', () => {
  it('expires a previously fresh quote after five minutes', () => {
    expect(expireStaleFeed(feed('live'), 1000 + 297000).status).toBe('live');
    const expired = expireStaleFeed(feed('live'), 1000 + 299000);
    expect(expired.status).toBe('stale');
    expect(expired.message).toMatch(/five-minute/);
  });

  it('keeps closed and manually refreshing states distinct', () => {
    expect(expireStaleFeed(feed('closed'), 999999).status).toBe('closed');
    expect(expireStaleFeed(feed('refreshing'), 999999).status).toBe('refreshing');
  });
});
