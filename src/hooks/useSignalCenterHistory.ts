import { useEffect, useState } from 'react';
import type { Candle, Timeframe } from '../types';
import { BiquoteEurusdProvider } from '../lib/providers';
import { signalCenterRequestTimeframes } from '../lib/signalCenter';
import { mergeCandleHistory } from './useEurusdFeed';

export const SIGNAL_CENTER_HISTORY_REFRESH_MS = 30_000;
const REQUEST_TIMEOUT_MS = 12_000;
const provider = new BiquoteEurusdProvider();

export type SignalCenterHistoryStatus = 'connecting' | 'refreshing' | 'ready' | 'stale' | 'error';

export interface SignalCenterHistoryState {
  candles: Candle[] | null;
  status: SignalCenterHistoryStatus;
  updatedAt: number | null;
  error: string | null;
  source: string | null;
}

function errorText(reason: unknown, controller: AbortController): string {
  if (controller.signal.aborted) return 'The 12-second public-history request timeout elapsed.';
  return reason instanceof Error ? reason.message : String(reason);
}

/**
 * Additional closed-candle histories for Signal center. The selected interval is
 * already loaded by useEurusdFeed and is deliberately excluded to avoid duplicate requests.
 * This hook never creates demo data and makes no requests while inactive.
 */
export function useSignalCenterHistory(selectedTimeframe: Timeframe, active: boolean, autoScan: boolean) {
  const [cache, setCache] = useState<Partial<Record<Timeframe, SignalCenterHistoryState>>>({});
  const [refreshIndex, setRefreshIndex] = useState(0);

  useEffect(() => {
    if (!active || !autoScan) return;
    const timer = window.setInterval(() => setRefreshIndex((value) => value + 1), SIGNAL_CENTER_HISTORY_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [active, autoScan]);

  useEffect(() => {
    if (active) return;
    // Closing the view stops requests. Retained bars must be revalidated before
    // they can become current setups again when the view is reopened.
    setCache((current) => {
      let changed = false;
      const next = { ...current };
      for (const [key, previous] of Object.entries(current)) {
        if (!previous.candles?.length || previous.status === 'stale') continue;
        changed = true;
        next[key as Timeframe] = {
          ...previous,
          status: 'stale',
          error: previous.error ?? 'Signal center was closed; retained history requires revalidation.',
        };
      }
      return changed ? next : current;
    });
  }, [active]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const controllers = new Set<AbortController>();
    const timeframes = signalCenterRequestTimeframes(selectedTimeframe);

    for (const timeframe of timeframes) {
      const controller = new AbortController();
      controllers.add(controller);
      const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      setCache((current) => {
        const previous = current[timeframe];
        const hasRetainedCandles = Boolean(previous?.candles?.length);
        const mustRevalidate = previous?.status === 'stale' || previous?.status === 'error';
        return {
          ...current,
          [timeframe]: {
            candles: previous?.candles ?? null,
            status: hasRetainedCandles ? mustRevalidate ? 'stale' : 'refreshing' : 'connecting',
            updatedAt: previous?.updatedAt ?? null,
            error: mustRevalidate ? previous?.error ?? null : null,
            source: previous?.source ?? null,
          },
        };
      });

      void provider.getHistory(timeframe, 360, controller.signal)
        .then((history) => {
          if (cancelled) return;
          setCache((current) => ({
            ...current,
            [timeframe]: {
              candles: mergeCandleHistory(current[timeframe]?.candles ?? [], history.candles),
              status: 'ready',
              updatedAt: Date.now(),
              error: null,
              source: provider.label,
            },
          }));
        })
        .catch((reason: unknown) => {
          if (cancelled) return;
          const detail = errorText(reason, controller);
          setCache((current) => {
            const previous = current[timeframe];
            return {
              ...current,
              [timeframe]: {
                candles: previous?.candles ?? null,
                status: previous?.candles?.length ? 'stale' : 'error',
                updatedAt: previous?.updatedAt ?? null,
                error: detail,
                source: previous?.source ?? null,
              },
            };
          });
        })
        .finally(() => {
          window.clearTimeout(timeout);
          controllers.delete(controller);
        });
    }

    return () => {
      cancelled = true;
      for (const controller of controllers) controller.abort();
      controllers.clear();
    };
  }, [selectedTimeframe, active, refreshIndex]);

  return cache;
}
