import { useEffect, useMemo, useRef, useState } from 'react';
import type { Candle, Pair } from '../types';
import { validateHistoricalCandles, validateSynchronizedHistoricalSeries } from '../lib/catalogBacktest';
import { BiquoteEurusdProvider } from '../lib/providers';
import { getSynchronizedTimeframeRequirement, ruleTimeframeLabel, type RuleTimeframe } from '../lib/ruleCatalog';
import type { SynchronizedSeries } from '../lib/ruleEngine';
import type { PaperDataKind } from '../lib/paperTrading';
import { mergeCandleHistory } from './useEurusdFeed';

const provider = new BiquoteEurusdProvider();
const TIMEOUT_MS = 12000;

interface RemoteState {
  candles: Candle[];
  timeframe: RuleTimeframe | null;
  label: string;
  loadedAt: number | null;
  loading: boolean;
  stale: boolean;
  error: string;
}

const EMPTY_REMOTE: RemoteState = {
  candles: [],
  timeframe: null,
  label: '',
  loadedAt: null,
  loading: false,
  stale: false,
  error: '',
};

export function useSynchronizedSeries({
  baseCandles,
  timeframe,
  source,
  pair,
  customSeries,
  customNames,
}: {
  baseCandles: Candle[];
  timeframe: RuleTimeframe | null;
  source: PaperDataKind;
  pair: Pair;
  customSeries: Record<string, Candle[]>;
  customNames: Record<string, string>;
}) {
  const requirement = timeframe ? getSynchronizedTimeframeRequirement(timeframe) : undefined;
  const [remote, setRemote] = useState<RemoteState>(EMPTY_REMOTE);
  const remoteRef = useRef(remote);
  remoteRef.current = remote;

  useEffect(() => {
    if (source !== 'biquote' || !requirement || !baseCandles.length) {
      remoteRef.current = EMPTY_REMOTE;
      setRemote(EMPTY_REMOTE);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
    const previous = remoteRef.current.timeframe === requirement.higherTimeframe ? remoteRef.current : EMPTY_REMOTE;
    const loadingState: RemoteState = {
      ...previous,
      timeframe: requirement.higherTimeframe,
      label: `Biquote EURUSD ${requirement.higherTimeframe} limit=1000`,
      loading: true,
      stale: true,
      error: '',
    };
    remoteRef.current = loadingState;
    setRemote(loadingState);

    const load = async () => {
      try {
        const history = await provider.getHistory(requirement.higherTimeframe, 1000, controller.signal);
        if (cancelled) return;
        const retained = remoteRef.current.timeframe === requirement.higherTimeframe ? remoteRef.current.candles : [];
        const candidate: SynchronizedSeries = {
          candles: mergeCandleHistory(retained, history.candles),
          timeframe: requirement.higherTimeframe,
          label: `Biquote EURUSD ${requirement.higherTimeframe} limit=1000`,
        };
        const validationError = validateHistoricalCandles(candidate.candles, candidate.timeframe)
          ?? validateSynchronizedHistoricalSeries(baseCandles, timeframe!, candidate, requirement.ruleId, baseCandles.length - 1);
        if (validationError) throw new Error(validationError);
        const next: RemoteState = {
          candles: candidate.candles,
          timeframe: candidate.timeframe,
          label: candidate.label ?? '',
          loadedAt: Date.now(),
          loading: false,
          stale: false,
          error: '',
        };
        remoteRef.current = next;
        setRemote(next);
      } catch (reason) {
        if (cancelled) return;
        const detail = controller.signal.aborted
          ? 'The 12-second synchronized-history request timed out.'
          : reason instanceof Error ? reason.message : String(reason);
        const current = remoteRef.current;
        const next: RemoteState = {
          ...current,
          timeframe: requirement.higherTimeframe,
          loading: false,
          stale: true,
          error: `Synchronized ${ruleTimeframeLabel(requirement.higherTimeframe)} data for Rule ${requirement.ruleId} is unavailable: ${detail}${detail.endsWith('.') ? '' : '.'} The affected rule remains blocked; no demo pair is substituted.`,
        };
        remoteRef.current = next;
        setRemote(next);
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
  }, [source, requirement, baseCandles, timeframe]);

  return useMemo(() => {
    if (!requirement || !timeframe) return { requirement: undefined, series: null, error: '', loading: false, loadedAt: null };

    if (source === 'biquote') {
      const remoteMatches = remote.timeframe === requirement.higherTimeframe;
      const series = remote.candles.length && remoteMatches
        ? {
            candles: remote.candles,
            timeframe: requirement.higherTimeframe,
            stale: remote.stale || remote.loading || Boolean(remote.error),
            label: remote.label,
          } satisfies SynchronizedSeries
        : null;
      return {
        requirement,
        series,
        error: remoteMatches ? remote.error : '',
        loading: remoteMatches ? remote.loading : false,
        loadedAt: remoteMatches ? remote.loadedAt : null,
      };
    }

    if (source === 'demo') {
      return {
        requirement,
        series: null,
        error: `Rule ${requirement.ruleId} requires a real synchronized ${ruleTimeframeLabel(requirement.higherTimeframe)}/${ruleTimeframeLabel(timeframe)} pair. Unrelated generated demo series are not substituted, so this rule remains blocked.`,
        loading: false,
        loadedAt: null,
      };
    }

    const key = `${pair}-${requirement.higherTimeframe}`;
    const candles = customSeries[key] ?? [];
    const label = customNames[key] ?? '';
    if (!candles.length) {
      return {
        requirement,
        series: null,
        error: `Rule ${requirement.ruleId} needs a synchronized ${ruleTimeframeLabel(requirement.higherTimeframe)} CSV. Select ${ruleTimeframeLabel(requirement.higherTimeframe)} in Data sources and import that file alongside the ${ruleTimeframeLabel(timeframe)} file.`,
        loading: false,
        loadedAt: null,
      };
    }
    const candidate: SynchronizedSeries = { candles, timeframe: requirement.higherTimeframe, label };
    const error = validateHistoricalCandles(candles, requirement.higherTimeframe)
      ?? validateSynchronizedHistoricalSeries(baseCandles, timeframe, candidate, requirement.ruleId, baseCandles.length - 1)
      ?? '';
    return {
      requirement,
      series: { ...candidate, stale: Boolean(error) },
      error,
      loading: false,
      loadedAt: null,
    };
  }, [requirement, timeframe, source, remote, pair, customSeries, customNames, baseCandles]);
}
