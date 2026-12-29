import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Candle, FeedStatus, MarketQuote } from '../types';
import { RULE_CATALOG, getRuleDefinition, ruleTimeframeMilliseconds, type RuleTimeframe } from '../lib/ruleCatalog';
import { CatalogEvaluator, type SynchronizedSeries } from '../lib/ruleEngine';
import {
  DEFAULT_PAPER_SETTINGS,
  closeManually,
  closePaperPosition,
  emptyPaperState,
  evaluatePaperExit,
  getPaperMetrics,
  getPaperSessionGate,
  markPaperPosition,
  openPaperPosition,
  paperPositionId,
  validatePaperSettings,
  type PaperAlarmKind,
  type PaperDataKind,
  type PaperPosition,
  type PaperSettings,
  type PaperState,
} from '../lib/paperTrading';

export type AlarmPermission = NotificationPermission | 'unsupported';

interface PaperFeed {
  candles: Candle[];
  timeframe: RuleTimeframe | null;
  quote: MarketQuote | null;
  source: PaperDataKind;
  synchronizedSeries?: SynchronizedSeries | null;
  feedStatus?: FeedStatus;
  active: boolean;
}

const SETTINGS_KEY = 'pipwise-paper-settings';
const RULES_KEY = 'pipwise-paper-rules';
const RULES_VERSION_KEY = 'pipwise-paper-rules-version';
const RULES_SELECTION_VERSION = 2;
const ALL_RULE_IDS = RULE_CATALOG.map((rule) => rule.id);

function loadSettings(): PaperSettings {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    if (!saved) return DEFAULT_PAPER_SETTINGS;
    const parsed = { ...DEFAULT_PAPER_SETTINGS, ...JSON.parse(saved) };
    return validatePaperSettings(parsed) ? DEFAULT_PAPER_SETTINGS : parsed;
  } catch {
    return DEFAULT_PAPER_SETTINGS;
  }
}

export function loadEnabledRules(): number[] {
  const allRules = () => [...ALL_RULE_IDS];
  try {
    if (Number(localStorage.getItem(RULES_VERSION_KEY)) !== RULES_SELECTION_VERSION) return allRules();
    const saved = localStorage.getItem(RULES_KEY);
    if (!saved) return allRules();
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) return allRules();
    return [...new Set(parsed.filter((id): id is number => typeof id === 'number' && Boolean(getRuleDefinition(id))))];
  } catch {
    return allRules();
  }
}

export function getPaperEvaluationKey(seriesKey: string | null, synchronized: SynchronizedSeries | null): string | null {
  if (!seriesKey) return null;
  const synchronizedKey = synchronized
    ? `${synchronized.timeframe}:${synchronized.candles[synchronized.candles.length - 1]?.time ?? 'empty'}:${synchronized.stale ? 'stale' : 'fresh'}`
    : 'none';
  return `${seriesKey}:${synchronizedKey}`;
}

function notificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function usePaperTrading({ candles, timeframe, quote, source, synchronizedSeries = null, feedStatus, active }: PaperFeed) {
  const [settings, setSettings] = useState<PaperSettings>(loadSettings);
  const [enabledRuleIds, setEnabledRuleIds] = useState<number[]>(loadEnabledRules);
  const [running, setRunning] = useState(false);
  const [state, setState] = useState<PaperState>(() => emptyPaperState(settings.startingBalance));
  const [alarmPermission, setAlarmPermission] = useState<AlarmPermission>(() => notificationSupported() ? Notification.permission : 'unsupported');
  const stateRef = useRef(state);
  const settingsRef = useRef(settings);
  const lastSeriesRef = useRef<string | null>(null);
  const processedEntriesRef = useRef<Set<string>>(new Set());
  const alarmCounterRef = useRef(0);
  const previousSourceRef = useRef(source);
  const previousTimeframeRef = useRef(timeframe);
  const latestCandle = candles[candles.length - 1];
  const latestIndex = candles.length - 1;
  const markPrice = quote?.mid ?? latestCandle?.close;
  const evaluator = useMemo(
    () => timeframe && candles.length ? new CatalogEvaluator(candles, timeframe, synchronizedSeries) : null,
    [candles, timeframe, synchronizedSeries],
  );
  const seriesKey = latestCandle ? String(latestCandle.time) : null;
  const evaluationKey = getPaperEvaluationKey(seriesKey, synchronizedSeries);
  const latestCandleCloseTime = latestCandle ? latestCandle.time + (timeframe ? ruleTimeframeMilliseconds(timeframe) : 86_400_000) : null;
  const markTimestamp = source === 'biquote' ? quote?.timestamp ?? latestCandleCloseTime : latestCandleCloseTime ?? Date.now();
  const sessionTimestamp = source === 'biquote' ? quote?.timestamp ?? null : Date.now();
  const sessionGate = sessionTimestamp === null ? null : getPaperSessionGate(sessionTimestamp);
  const canOpen = active && source !== 'csv' && (source !== 'biquote' || feedStatus === 'live');

  const commitState = useCallback((updater: (current: PaperState) => PaperState): PaperState => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
    return next;
  }, []);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    settingsRef.current = settings;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Storage is optional; paper trading remains session-local when it is unavailable.
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(RULES_KEY, JSON.stringify(enabledRuleIds));
      localStorage.setItem(RULES_VERSION_KEY, String(RULES_SELECTION_VERSION));
    } catch {
      // Ignore storage failures without changing the in-memory selection.
    }
  }, [enabledRuleIds]);

  const emitAlarm = useCallback((kind: PaperAlarmKind, title: string, body: string) => {
    alarmCounterRef.current += 1;
    const alarm = {
      id: `alarm-${Date.now()}-${alarmCounterRef.current}`,
      kind,
      title,
      body,
      timestamp: Date.now(),
      read: false,
    };
    commitState((current) => ({ ...current, alarms: [alarm, ...current.alarms].slice(0, 100) }));
    if ((kind === 'entry' || kind === 'exit') && notificationSupported() && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, tag: alarm.id });
      } catch {
        // The in-app alarm remains available on browsers that block construction.
      }
    }
  }, [commitState]);

  const resetAccount = useCallback((startingBalance = settingsRef.current.startingBalance) => {
    lastSeriesRef.current = null;
    processedEntriesRef.current.clear();
    commitState(() => emptyPaperState(startingBalance));
    setRunning(false);
    emitAlarm('info', 'Paper account reset', `Simulated balance reset to $${startingBalance.toFixed(2)}. No broker account was affected.`);
  }, [commitState, emitAlarm]);

  const updateSettings = useCallback((next: PaperSettings): string | null => {
    const error = validatePaperSettings(next);
    if (error) return error;
    const balanceChanged = next.startingBalance !== settingsRef.current.startingBalance;
    settingsRef.current = next;
    setSettings(next);
    if (balanceChanged) {
      lastSeriesRef.current = null;
      processedEntriesRef.current.clear();
      commitState(() => emptyPaperState(next.startingBalance));
      setRunning(false);
      emitAlarm('info', 'Paper settings applied', `Starting balance changed to $${next.startingBalance.toFixed(2)}; the simulated account was reset.`);
    } else {
      emitAlarm('info', 'Paper settings applied', 'Risk, cost, slippage, or position-limit assumptions changed. Existing paper positions keep their original fill assumptions.');
    }
    return null;
  }, [commitState, emitAlarm]);

  const toggleRule = useCallback((ruleId: number) => {
    if (!getRuleDefinition(ruleId)) return;
    setEnabledRuleIds((current) => current.includes(ruleId) ? current.filter((id) => id !== ruleId) : [...current, ruleId]);
  }, []);

  const enableAllRules = useCallback(() => {
    setEnabledRuleIds([...ALL_RULE_IDS]);
  }, []);

  const disableAllRules = useCallback(() => setEnabledRuleIds([]), []);

  const requestAlarmPermission = useCallback(async (): Promise<AlarmPermission> => {
    if (!notificationSupported()) {
      setAlarmPermission('unsupported');
      emitAlarm('warning', 'Browser alarms unavailable', 'This browser does not expose the Notification API. In-app alarms will still be recorded.');
      return 'unsupported';
    }
    try {
      const permission = await Notification.requestPermission();
      setAlarmPermission(permission);
      if (permission === 'granted') {
        emitAlarm('info', 'Browser alarms enabled', 'Paper entries and exits can now create browser notifications. They are still simulated events.');
        try {
          new Notification('Pipwise paper alarms enabled', { body: 'Simulated EUR/USD paper trading only; no broker orders are sent.' });
        } catch {
          // Permission was granted even if this browser cannot construct a notification.
        }
      } else {
        emitAlarm('warning', 'Browser alarms not enabled', `Browser permission is ${permission}. In-app alarms remain available.`);
      }
      return permission;
    } catch {
      emitAlarm('warning', 'Browser alarms could not be requested', 'Check browser notification settings. In-app alarms remain available.');
      return Notification.permission;
    }
  }, [emitAlarm]);

  const markAlarmRead = useCallback((id: string) => {
    commitState((current) => ({ ...current, alarms: current.alarms.map((alarm) => alarm.id === id ? { ...alarm, read: true } : alarm) }));
  }, [commitState]);

  const clearAlarms = useCallback(() => {
    commitState((current) => ({ ...current, alarms: [] }));
  }, [commitState]);

  const closePosition = useCallback((id: string) => {
    const position = stateRef.current.positions.find((item) => item.id === id);
    if (!position || !latestCandle || markPrice === undefined || markTimestamp === null) return;
    const closed = closeManually(position, markPrice, latestIndex, markTimestamp, stateRef.current.balance);
    commitState((current) => ({
      ...current,
      balance: closed.balance,
      realizedPnl: current.realizedPnl + closed.position.pnl,
      positions: current.positions.filter((item) => item.id !== id),
      closedPositions: [closed.position, ...current.closedPositions],
    }));
    emitAlarm('exit', `Paper position closed · Rule ${String(position.ruleId).padStart(2, '0')}`, `${position.ruleName} ${position.direction} closed manually at ${closed.position.exitPrice?.toFixed(5)}. Simulated P&L: $${closed.position.pnl.toFixed(2)}.`);
  }, [commitState, emitAlarm, latestCandle, latestIndex, markPrice, markTimestamp]);

  // A source/timeframe change must not mix fill histories or evaluate an old position
  // against a different indicator series. Close and label the simulated positions.
  useEffect(() => {
    const sourceChanged = previousSourceRef.current !== source;
    const timeframeChanged = previousTimeframeRef.current !== timeframe;
    previousSourceRef.current = source;
    previousTimeframeRef.current = timeframe;
    if (!sourceChanged && !timeframeChanged) return;
    lastSeriesRef.current = null;
    processedEntriesRef.current.clear();
    const openPositions = stateRef.current.positions;
    if (!openPositions.length || !latestCandle || markPrice === undefined || markTimestamp === null) return;
    let balance = stateRef.current.balance;
    let realizedPnl = stateRef.current.realizedPnl;
    const closedPositions = [...stateRef.current.closedPositions];
    for (const position of openPositions) {
      const closed = closeManually(position, markPrice, latestIndex, markTimestamp, balance);
      balance = closed.balance;
      realizedPnl += closed.position.pnl;
      closedPositions.unshift(closed.position);
      emitAlarm('exit', 'Paper position closed after data change', `Rule ${String(position.ruleId).padStart(2, '0')} ${position.ruleName} was closed because the source or timeframe changed. Simulated P&L: $${closed.position.pnl.toFixed(2)}.`);
    }
    commitState((current) => ({ ...current, balance, realizedPnl, positions: [], closedPositions }));
  }, [source, timeframe, latestCandle, latestIndex, markPrice, markTimestamp, commitState, emitAlarm]);

  // The guide requires flat positioning over the weekend and during the daily cutoff.
  // Quote timestamps drive this check so H1/H4 positions are not limited to their own bar closes.
  useEffect(() => {
    if (!running || sessionTimestamp === null || markPrice === undefined || !latestCandle) return;
    const gate = getPaperSessionGate(sessionTimestamp);
    const openPositions = stateRef.current.positions;
    if (gate.open || !openPositions.length) return;
    let next = stateRef.current;
    const exitEvents: PaperPosition[] = [];
    for (const position of openPositions) {
      const closed = closePaperPosition(position, markPrice, latestIndex, sessionTimestamp, { reason: gate.reason, status: 'session' }, next.balance);
      next = {
        ...next,
        balance: closed.balance,
        realizedPnl: next.realizedPnl + closed.position.pnl,
        closedPositions: [closed.position, ...next.closedPositions],
      };
      exitEvents.push(closed.position);
    }
    next = { ...next, positions: [] };
    commitState(() => next);
    for (const position of exitEvents) {
      emitAlarm('exit', `Paper session-cutoff exit · Rule ${String(position.ruleId).padStart(2, '0')}`, `${position.ruleName}: ${gate.reason}. Simulated P&L $${position.pnl.toFixed(2)}; no position was carried across the cutoff.`);
    }
  }, [running, sessionTimestamp, markPrice, latestCandle, latestIndex, commitState, emitAlarm]);

  useEffect(() => {
    if (!running || !active || !evaluator || !timeframe || !latestCandle || !latestCandleCloseTime || !seriesKey || !evaluationKey || lastSeriesRef.current === evaluationKey) return;
    lastSeriesRef.current = evaluationKey;
    const index = latestIndex;
    const exitedRuleIds = new Set<number>();
    const exitEvents: PaperPosition[] = [];
    const entryEvents: PaperPosition[] = [];
    let next = stateRef.current;
    const remainingPositions: PaperPosition[] = [];

    // Monitor old positions before considering any new entry on this candle.
    for (const position of next.positions) {
      const decision = evaluatePaperExit(position, latestCandle, index, evaluator);
      if (!decision) {
        remainingPositions.push(position);
        continue;
      }
      const closed = closePaperPosition(position, decision.marketPrice, index, latestCandleCloseTime, decision, next.balance);
      next = {
        ...next,
        balance: closed.balance,
        realizedPnl: next.realizedPnl + closed.position.pnl,
        closedPositions: [closed.position, ...next.closedPositions],
      };
      exitedRuleIds.add(position.ruleId);
      exitEvents.push(closed.position);
    }
    next = { ...next, positions: remainingPositions };

    // A rule cannot re-enter on the same candle that closed its prior position.
    if (canOpen) {
      for (const ruleId of enabledRuleIds) {
        if (next.positions.length >= settings.maxOpenPositions) break;
        if (exitedRuleIds.has(ruleId) || next.positions.some((position) => position.ruleId === ruleId)) continue;
        const rule = getRuleDefinition(ruleId);
        if (!rule || !rule.timeframes.includes(timeframe)) continue;
        const evaluation = evaluator.evaluate(ruleId, index);
        if (evaluation.status !== 'signal' || !evaluation.signal) continue;
        const signal = evaluation.signal;
        if (!getPaperSessionGate(signal.timestamp).open) continue;
        const processedKey = `${paperPositionId(signal)}:${seriesKey}`;
        if (processedEntriesRef.current.has(processedKey)) continue;
        const position = openPaperPosition(signal, rule.name, source, next.balance, settings);
        if (!position) continue;
        processedEntriesRef.current.add(processedKey);
        next = { ...next, positions: [...next.positions, position] };
        entryEvents.push(position);
      }
    }

    commitState(() => next);
    for (const position of exitEvents) {
      emitAlarm('exit', `Paper exit · Rule ${String(position.ruleId).padStart(2, '0')}`, `${position.ruleName} ${position.direction}: ${position.exitReason}. Simulated P&L $${position.pnl.toFixed(2)} (${position.pnlPips.toFixed(1)} pips).`);
    }
    for (const position of entryEvents) {
      emitAlarm('entry', `Paper entry · Rule ${String(position.ruleId).padStart(2, '0')}`, `${position.ruleName} ${position.direction} at ${position.entry.toFixed(5)} on ${position.timeframe}. Simulated fill; risk reference ${position.stopLoss.toFixed(5)} (no stop exit)${position.takeProfit ? `; target ${position.takeProfit.toFixed(5)}` : ''}. Stop and maxBars/time exits are disabled.`);
    }
  }, [running, active, canOpen, evaluator, timeframe, latestCandle, latestCandleCloseTime, latestIndex, seriesKey, evaluationKey, enabledRuleIds, settings, source, commitState, emitAlarm]);

  const marks = useMemo(() => {
    if (markPrice === undefined) return {};
    return Object.fromEntries(state.positions.map((position) => [position.id, markPaperPosition(position, markPrice)]));
  }, [state.positions, markPrice]);
  const metrics = useMemo(() => getPaperMetrics(state, markPrice), [state, markPrice]);

  return {
    state,
    settings,
    enabledRuleIds,
    running,
    alarmPermission,
    metrics,
    marks,
    markPrice,
    canOpen,
    sessionGate,
    setRunning,
    toggleRule,
    enableAllRules,
    disableAllRules,
    updateSettings,
    resetAccount,
    requestAlarmPermission,
    markAlarmRead,
    clearAlarms,
    closePosition,
  };
}
