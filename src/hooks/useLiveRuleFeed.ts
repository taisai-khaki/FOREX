import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BiquoteEurusdProvider } from '../lib/providers';
import { LiveMonitor, type LiveMonitorSnapshot, type LiveQuoteStatus } from '../lib/liveMonitor';
import {
  getLiveRuleVariants,
  getPublicLiveBlockedRuleCount,
  getPublicLiveEvaluatorCount,
  type LiveDetection,
  type LiveRuleVariant,
  type LiveSeriesState,
} from '../lib/liveRuleEngine';
import { ruleTimeframeLabel, type RuleTimeframe } from '../lib/ruleCatalog';

export const PUBLIC_LIVE_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '4h'] as const satisfies readonly RuleTimeframe[];
export const LIVE_HISTORY_REFRESH_MS = 10_000;
export const LIVE_QUOTE_REFRESH_MS = 5_000;
export const LIVE_CALENDAR_REFRESH_MS = 15_000;
const REQUEST_TIMEOUT_MS = 12_000;
const provider = new BiquoteEurusdProvider();

export type LiveNotificationPermission = NotificationPermission | 'unsupported';

export interface LiveAlertEvent extends LiveDetection {
  detectedAt: number;
  delayed: boolean;
  read: boolean;
}

function initialSnapshot(): LiveMonitorSnapshot {
  const monitor = new LiveMonitor();
  monitor.setRunning(false);
  return monitor.getSnapshot();
}

function notificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function reasonText(reason: unknown, controller: AbortController): string {
  if (controller.signal.aborted) return 'The 12-second public-data request timeout elapsed.';
  return reason instanceof Error ? reason.message : String(reason);
}

export function useLiveRuleFeed() {
  const [running, setRunning] = useState(false);
  const [snapshot, setSnapshot] = useState<LiveMonitorSnapshot>(initialSnapshot);
  const [events, setEvents] = useState<LiveAlertEvent[]>([]);
  const [permission, setPermission] = useState<LiveNotificationPermission>(() => notificationSupported() ? Notification.permission : 'unsupported');
  const [notice, setNotice] = useState('Monitor stopped. No public requests are made until you start it.');
  const monitorRef = useRef<LiveMonitor | null>(null);
  const loggedKeysRef = useRef<Set<string>>(new Set());

  const emitDetections = useCallback((detections: LiveDetection[]) => {
    if (!detections.length) return;
    const detectedAt = Date.now();
    const fresh = detections.filter((detection) => {
      if (loggedKeysRef.current.has(detection.id)) return false;
      loggedKeysRef.current.add(detection.id);
      return true;
    });
    if (!fresh.length) return;
    const alerts: LiveAlertEvent[] = fresh.map((detection) => ({
      ...detection,
      detectedAt,
      delayed: detection.timestamp > detection.candleCloseTime || detectedAt - detection.candleCloseTime > LIVE_HISTORY_REFRESH_MS * 2,
      read: false,
    }));
    setEvents((current) => [...alerts.reverse(), ...current].slice(0, 100));
    setNotice(`${alerts.length} new closed-candle ${alerts.length === 1 ? 'alert' : 'alerts'} recorded. Public partial coverage; no order was sent.`);
    if (!notificationSupported() || Notification.permission !== 'granted') return;
    for (const alert of alerts) {
      try {
        new Notification(`R${String(alert.ruleId).padStart(2, '0')} ${alert.direction} · ${ruleTimeframeLabel(alert.timeframe)}`, {
          body: `${alert.ruleName} at ${alert.price.toFixed(5)}. Public signal-only alert; no broker order was sent.`,
          tag: alert.id,
        });
      } catch {
        setNotice('An in-app alert was recorded, but the browser blocked its notification construction.');
      }
    }
  }, []);

  useEffect(() => {
    if (!running) return;
    const monitor = new LiveMonitor();
    monitorRef.current = monitor;
    setSnapshot(monitor.getSnapshot());
    let cancelled = false;
    const controllers = new Set<AbortController>();
    const inFlight = new Set<string>();

    const begin = (key: string): AbortController | null => {
      if (cancelled || inFlight.has(key)) return null;
      inFlight.add(key);
      const controller = new AbortController();
      controllers.add(controller);
      window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      return controller;
    };
    const finish = (key: string, controller: AbortController) => {
      inFlight.delete(key);
      controllers.delete(controller);
    };
    const publish = (detections: LiveDetection[]) => {
      if (cancelled) return;
      emitDetections(detections);
      setSnapshot(monitor.getSnapshot());
    };

    const loadHistory = async (timeframe: RuleTimeframe) => {
      const key = `history:${timeframe}`;
      const controller = begin(key);
      if (!controller) return;
      try {
        const history = await provider.getHistory(timeframe, 1000, controller.signal);
        if (cancelled) return;
        publish(monitor.applyHistorySuccess(timeframe, history.candles, Date.now()));
      } catch (reason) {
        if (cancelled) return;
        monitor.applyHistoryFailure(timeframe, reasonText(reason, controller), Date.now());
        setSnapshot(monitor.getSnapshot());
      } finally {
        finish(key, controller);
      }
    };

    const loadQuote = async () => {
      const controller = begin('quote');
      if (!controller) return;
      try {
        const tick = await provider.getQuote(controller.signal);
        if (cancelled) return;
        publish(monitor.applyQuoteSuccess(tick.status, tick.quote, Date.now()));
      } catch (reason) {
        if (cancelled) return;
        monitor.applyQuoteFailure(reasonText(reason, controller), Date.now());
        setSnapshot(monitor.getSnapshot());
      } finally {
        finish('quote', controller);
      }
    };

    const loadCalendar = async () => {
      const controller = begin('calendar');
      if (!controller) return;
      try {
        const now = Date.now();
        const events = await provider.getCalendar(now - 3 * 86_400_000, now + 86_400_000, ['US', 'EU', 'GB'], controller.signal);
        if (cancelled) return;
        publish(monitor.applyCalendarSuccess(events, Date.now()));
      } catch (reason) {
        if (cancelled) return;
        monitor.applyCalendarFailure(reasonText(reason, controller), Date.now());
        setSnapshot(monitor.getSnapshot());
      } finally {
        finish('calendar', controller);
      }
    };

    for (const timeframe of PUBLIC_LIVE_TIMEFRAMES) void loadHistory(timeframe);
    void loadQuote();
    void loadCalendar();
    const historyTimer = window.setInterval(() => {
      for (const timeframe of PUBLIC_LIVE_TIMEFRAMES) void loadHistory(timeframe);
    }, LIVE_HISTORY_REFRESH_MS);
    const quoteTimer = window.setInterval(() => void loadQuote(), LIVE_QUOTE_REFRESH_MS);
    const calendarTimer = window.setInterval(() => void loadCalendar(), LIVE_CALENDAR_REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearInterval(historyTimer);
      window.clearInterval(quoteTimer);
      window.clearInterval(calendarTimer);
      for (const controller of controllers) controller.abort();
      controllers.clear();
      monitor.setRunning(false);
    };
  }, [running, emitDetections]);

  const start = useCallback(() => {
    setNotice('Starting public monitor. The first validated window is only a baseline; historical alerts are not backfilled.');
    setRunning(true);
  }, []);

  const pause = useCallback(() => {
    const monitor = monitorRef.current;
    if (monitor) {
      monitor.setRunning(false);
      setSnapshot(monitor.getSnapshot());
    }
    setRunning(false);
    setNotice('Public monitor paused. Requests and browser alerts stop; the existing signal log is retained.');
  }, []);

  const requestNotificationPermission = useCallback(async (): Promise<LiveNotificationPermission> => {
    if (!notificationSupported()) {
      setPermission('unsupported');
      setNotice('This browser does not expose notifications. The in-app signal log still works.');
      return 'unsupported';
    }
    try {
      const next = await Notification.requestPermission();
      setPermission(next);
      setNotice(next === 'granted'
        ? 'Browser notifications enabled for new public signal-only alerts while this app remains open.'
        : `Browser permission is ${next}. New alerts remain available in the in-app log.`);
      return next;
    } catch {
      setNotice('Browser permission could not be requested. The in-app signal log still works.');
      return Notification.permission;
    }
  }, []);

  const clearEvents = useCallback(() => {
    setEvents([]);
    setNotice('Signal log cleared. De-duplication remains active for candles already processed.');
  }, []);

  const markEventRead = useCallback((id: string) => {
    setEvents((current) => current.map((event) => event.id === id ? { ...event, read: true } : event));
  }, []);

  const variants = useMemo<LiveRuleVariant[]>(() => getLiveRuleVariants(snapshot.context), [snapshot]);
  const series = snapshot.context.series;
  const quoteStatus: LiveQuoteStatus = snapshot.quote.status;

  return {
    running,
    start,
    pause,
    snapshot,
    series: series as Partial<Record<RuleTimeframe, LiveSeriesState>>,
    calendar: snapshot.context.calendar,
    calendarStatus: snapshot.context.calendarStatus,
    calendarError: snapshot.context.calendarError,
    quote: snapshot.quote.quote,
    quoteStatus,
    quoteError: snapshot.quote.error,
    variants,
    events,
    unreadCount: events.filter((event) => !event.read).length,
    permission,
    requestNotificationPermission,
    clearEvents,
    markEventRead,
    notice,
    evaluatorCount: getPublicLiveEvaluatorCount(),
    blockedRuleCount: getPublicLiveBlockedRuleCount(),
  };
}

export type LiveRuleFeedController = ReturnType<typeof useLiveRuleFeed>;
