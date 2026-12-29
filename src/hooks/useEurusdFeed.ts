import { useCallback, useEffect, useRef, useState } from 'react';
import type { Candle, FeedState, Timeframe } from '../types';
import { BiquoteEurusdProvider } from '../lib/providers';

const provider = new BiquoteEurusdProvider();
export const PUBLIC_QUOTE_REFRESH_MS = 1000;
export const PUBLIC_HISTORY_REFRESH_MS = 30000;

export function mergeCandleHistory(previous: Candle[], incoming: Candle[]): Candle[] {
  return [...new Map([...previous, ...incoming].map((candle) => [candle.time, candle])).values()]
    .sort((a, b) => a.time - b.time);
}
const TIMEOUT_MS = 12000;

const connectingFeed: FeedState = {
  status: 'connecting',
  candles: null,
  quote: null,
  updatedAt: null,
  message: 'Contacting Biquote for public EUR/USD data. No simulated candles or detector signals are shown until the initial request succeeds or fails.',
  source: null,
};

const disabledFeed: FeedState = {
  status: 'fallback',
  candles: null,
  quote: null,
  updatedAt: null,
  message: 'The public feed is disabled. Showing simulated EUR/USD candles.',
  source: null,
};

export function expireStaleFeed(feed: FeedState, now: number): FeedState {
  if (feed.status !== 'live' || !feed.quote || !feed.updatedAt) return feed;
  const effectiveAge = feed.quote.quoteAgeSeconds + Math.max(0, (now - feed.updatedAt) / 1000);
  if (effectiveAge <= 300) return feed;
  return {
    ...feed,
    status: 'stale',
    message: 'The last public quote has exceeded the five-minute freshness threshold. Showing the last real candles with a stale warning.',
  };
}

function successMessage(status: FeedState['status'], source: string): string {
  if (status === 'live') return `Fresh indicative EUR/USD data received from ${source}. Detector signals still use closed candles only.`;
  if (status === 'closed') return 'The market is closed. Showing the last validated Biquote candles and quote—not simulated prices.';
  return 'Biquote reports a stale quote. Showing the last real candles with a stale warning; no demo substitution.';
}

export function useEurusdFeed(timeframe: Timeframe, autoScan: boolean, suspended: boolean) {
  const [enabled, setEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem('pipwise-eurusd-public-feed');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [cache, setCache] = useState<Partial<Record<Timeframe, FeedState>>>({});
  const [refreshIndex, setRefreshIndex] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const cacheRef = useRef(cache);
  const quoteRequestVersionRef = useRef(0);
  const quoteControllerRef = useRef<AbortController | null>(null);
  cacheRef.current = cache;
  const isActive = enabled && !suspended;

  useEffect(() => {
    try {
      localStorage.setItem('pipwise-eurusd-public-feed', String(enabled));
    } catch {
      // The feed still works when storage is unavailable; the choice simply is not persisted.
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => setNow(Date.now()), 10000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  useEffect(() => {
    if (!isActive) return;
    // A full snapshot supersedes any slower quote request already in flight.
    quoteRequestVersionRef.current += 1;
    quoteControllerRef.current?.abort();
    quoteControllerRef.current = null;
    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), TIMEOUT_MS);

    setCache((current) => {
      const previous = current[timeframe];
      return {
        ...current,
        [timeframe]: {
          status: previous?.candles ? 'refreshing' : 'connecting',
          candles: previous?.candles ?? null,
          quote: previous?.quote ?? null,
          updatedAt: previous?.updatedAt ?? null,
          message: previous?.candles ? 'Refreshing public EUR/USD data…' : connectingFeed.message,
          source: previous?.source ?? null,
        },
      };
    });

    const load = async () => {
      try {
        const snapshot = await provider.getSnapshot(timeframe, 360, controller.signal);
        if (cancelled) return;
        setCache((current) => {
          const previousCandles = current[timeframe]?.candles ?? [];
          const merged = mergeCandleHistory(previousCandles, snapshot.candles);
          return {
            ...current,
            [timeframe]: {
              status: snapshot.status,
              candles: merged,
              quote: snapshot.quote,
              updatedAt: Date.now(),
              message: successMessage(snapshot.status, snapshot.source),
              source: snapshot.source,
            },
          };
        });
      } catch (reason) {
        const timedOut = controller.signal.aborted && !cancelled;
        const detail = timedOut
          ? 'The 12-second request timeout elapsed.'
          : reason instanceof Error ? reason.message : String(reason);
        controller.abort();
        if (cancelled) return;
        setCache((current) => {
          const previous = current[timeframe];
          const hasRealCandles = Boolean(previous?.candles?.length);
          return {
            ...current,
            [timeframe]: {
              status: hasRealCandles ? 'stale' : 'fallback',
              candles: previous?.candles ?? null,
              quote: previous?.quote ?? null,
              updatedAt: previous?.updatedAt ?? null,
              message: hasRealCandles
                ? `Biquote refresh failure: ${detail}${detail.endsWith('.') ? '' : '.'} Showing the last validated Biquote candles; check the quote timestamp before acting.`
                : `Biquote feed failure: ${detail}${detail.endsWith('.') ? '' : '.'} Showing simulated EUR/USD candles only as an explicit fallback—not live data or historical evidence.`,
              source: previous?.source ?? null,
            },
          };
        });
      } finally {
        window.clearTimeout(timeout);
      }
    };

    void load();
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [timeframe, refreshIndex, isActive]);

  // Price ticks poll every second without downloading the OHLC window each time.
  // A slow request is never overlapped by another quote request. Polling starts
  // only after validated real candles exist, so it cannot bypass the initial gate
  // or make a quote-only recovery look like a complete market-data snapshot.
  useEffect(() => {
    if (!autoScan || !isActive) return;
    let cancelled = false;
    let inFlight = false;

    const pollQuote = async () => {
      if (cancelled || inFlight) return;
      const requestedTimeframe = timeframe;
      const previous = cacheRef.current[requestedTimeframe];
      if (!previous?.candles?.length) return;

      inFlight = true;
      const version = ++quoteRequestVersionRef.current;
      const controller = new AbortController();
      quoteControllerRef.current = controller;
      const timeout = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const tick = await provider.getQuote(controller.signal);
        if (cancelled || version !== quoteRequestVersionRef.current) return;
        setCache((current) => {
          if (version !== quoteRequestVersionRef.current) return current;
          const existing = current[requestedTimeframe];
          if (!existing?.candles?.length) return current;
          // A late response must never replace a newer quote from a full snapshot.
          if (existing.quote && tick.quote.timestamp < existing.quote.timestamp) return current;
          return {
            ...current,
            [requestedTimeframe]: {
              ...existing,
              status: tick.status,
              quote: tick.quote,
              updatedAt: Date.now(),
              message: successMessage(tick.status, tick.source),
              source: tick.source,
            },
          };
        });
      } catch (reason) {
        if (cancelled || version !== quoteRequestVersionRef.current) return;
        const detail = controller.signal.aborted
          ? 'The 12-second quote request timeout elapsed.'
          : reason instanceof Error ? reason.message : String(reason);
        setCache((current) => {
          if (version !== quoteRequestVersionRef.current) return current;
          const existing = current[requestedTimeframe];
          if (!existing?.candles?.length) return current;
          return {
            ...current,
            [requestedTimeframe]: {
              ...existing,
              status: 'stale',
              message: `Biquote quote refresh failure: ${detail}${detail.endsWith('.') ? '' : '.'} Showing the last validated real quote and candles; automatic retry continues while the scanner runs.`,
            },
          };
        });
      } finally {
        window.clearTimeout(timeout);
        if (quoteControllerRef.current === controller) quoteControllerRef.current = null;
        inFlight = false;
      }
    };

    const timer = window.setInterval(() => void pollQuote(), PUBLIC_QUOTE_REFRESH_MS);
    return () => {
      cancelled = true;
      quoteRequestVersionRef.current += 1;
      window.clearInterval(timer);
      quoteControllerRef.current?.abort();
      quoteControllerRef.current = null;
    };
  }, [timeframe, autoScan, isActive]);

  useEffect(() => {
    if (!autoScan || !isActive) return;
    const timer = window.setInterval(() => setRefreshIndex((value) => value + 1), PUBLIC_HISTORY_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [autoScan, isActive]);

  const refresh = useCallback(() => setRefreshIndex((value) => value + 1), []);
  const activeCache = enabled ? cache : {};
  const rawFeed = isActive ? activeCache[timeframe] ?? connectingFeed : enabled ? connectingFeed : disabledFeed;
  const feed = expireStaleFeed(rawFeed, now);

  return { feed, cache: activeCache, enabled, setEnabled, refresh, isActive };
}
