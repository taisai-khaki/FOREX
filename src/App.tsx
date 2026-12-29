import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Database,
  Download,
  FileCode2,
  FlaskConical,
  LayoutDashboard,
  ListChecks,
  Menu,
  Radio,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { PAIRS, TIMEFRAMES, type Candle, type DataKind, type Pair, type Signal, type SignalCenterSeries, type StrategyConfig, type Timeframe, type Trade, type View } from './types';
import { createCsvTemplate, generateMarket } from './lib/market';
import { analyzeMarket, DEFAULT_STRATEGY, validateStrategy } from './lib/signals';
import { buildSignalHistory } from './lib/detectorHistory';
import { buildSignalCenterSnapshot } from './lib/signalCenter';
import { formatPrice, timeframeSeconds } from './lib/format';
import { useEurusdFeed } from './hooks/useEurusdFeed';
import { usePaperTrading } from './hooks/usePaperTrading';
import { useLiveRuleFeed } from './hooks/useLiveRuleFeed';
import { useSignalCenterHistory } from './hooks/useSignalCenterHistory';
import { useSynchronizedSeries } from './hooks/useSynchronizedSeries';
import Overview from './components/Overview';
import SignalsView from './components/SignalsView';
import BacktestView from './components/BacktestView';
import StrategyView from './components/StrategyView';
import DataSourcesView from './components/DataSourcesView';
import PublicFeedLoading from './components/PublicFeedLoading';
import PaperLabView from './components/PaperLabView';
import LiveRuleFeedView from './components/LiveRuleFeedView';
import CandleChart from './components/CandleChart';
import SignalModal from './components/SignalModal';
import { Logo, Modal, Toggle } from './components/ui';

const viewLabels: Record<View, string> = {
  overview: 'Overview',
  signals: 'Signal center',
  live: 'Live rule alerts · public partial',
  backtest: 'Backtesting · actual history',
  strategy: 'Strategy studio',
  paper: 'Paper lab · simulated',
  data: 'Data & MT5 downloads',
};

const navigation = [
  { id: 'overview' as View, label: 'Overview', icon: LayoutDashboard },
  { id: 'signals' as View, label: 'Signal center', icon: Radio },
  { id: 'live' as View, label: 'Live rule alerts', icon: Bell },
  { id: 'backtest' as View, label: 'Backtesting', icon: FlaskConical },
  { id: 'strategy' as View, label: 'Strategy studio', icon: SlidersHorizontal },
  { id: 'paper' as View, label: '72-rule paper lab', icon: ListChecks },
  { id: 'data' as View, label: 'Data & MT5 downloads', icon: Database },
];

function loadStrategy(): StrategyConfig {
  try {
    const saved = localStorage.getItem('pipwise-strategy');
    if (!saved) return DEFAULT_STRATEGY;
    const parsed = { ...DEFAULT_STRATEGY, ...JSON.parse(saved) };
    return validateStrategy(parsed) ? DEFAULT_STRATEGY : parsed;
  } catch {
    return DEFAULT_STRATEGY;
  }
}

function downloadText(content: string, name: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [view, setView] = useState<View>('overview');
  const [pair, setPair] = useState<Pair>('EUR/USD');
  const [timeframe, setTimeframe] = useState<Timeframe>('1h');
  const [strategy, setStrategy] = useState<StrategyConfig>(loadStrategy);
  const [autoScan, setAutoScan] = useState(true);
  const [tick, setTick] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(Date.now());
  const [customSeries, setCustomSeries] = useState<Record<string, Candle[]>>({});
  const [customNames, setCustomNames] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<{ signal: Signal; trade?: Trade; dataKind: DataKind } | null>(null);
  const [chartExpanded, setChartExpanded] = useState(false);
  const [infoModal, setInfoModal] = useState<'docs' | 'methodology' | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState('');

  const seriesKey = `${pair}-${timeframe}`;
  const isCsvActive = Boolean(customNames[seriesKey]);
  const {
    feed: publicFeed,
    cache: publicCache,
    enabled: feedEnabled,
    setEnabled: setFeedEnabled,
    refresh: refreshFeed,
    isActive: feedActive,
  } = useEurusdFeed(timeframe, autoScan, isCsvActive);
  const signalCenterHistoryCache = useSignalCenterHistory(timeframe, view === 'signals' && feedEnabled, autoScan);

  const demoAnchorRef = useRef<{ key: string; boundary: number } | null>(null);
  const demoCandles = useMemo(() => {
    const intervalMs = timeframeSeconds(timeframe) * 1000;
    const currentBoundary = Math.floor(Date.now() / intervalMs) * intervalMs;
    const key = `${pair}-${timeframe}`;
    if (demoAnchorRef.current?.key !== key) demoAnchorRef.current = { key, boundary: currentBoundary };
    const anchor = demoAnchorRef.current;
    const elapsedBoundaries = Math.max(0, Math.floor((currentBoundary - anchor.boundary) / intervalMs));
    const endTime = anchor.boundary + elapsedBoundaries * intervalMs;
    return generateMarket(pair, timeframe, 360 + elapsedBoundaries, endTime);
  }, [pair, timeframe, tick]);
  const publicCandles = feedEnabled ? publicFeed.candles : null;
  const isInitialPublicLoad = Boolean(
    feedEnabled && !isCsvActive && !publicCandles?.length
    && (publicFeed.status === 'connecting' || publicFeed.status === 'refreshing'),
  );
  const candles = useMemo(
    () => customSeries[seriesKey] ?? publicCandles ?? demoCandles,
    [customSeries, seriesKey, publicCandles, demoCandles],
  );
  const analysis = useMemo(() => analyzeMarket(candles, strategy, pair, timeframe), [candles, strategy, pair, timeframe]);
  // Overview intentionally retains its original H1 detector snapshot. The dedicated
  // Signal center snapshot below must not be replaced with these shared values.
  const oneHourPublicCandles = feedEnabled ? publicCache['1h']?.candles ?? null : null;
  const marketSeries = useMemo<Record<Pair, Candle[]>>(() => ({
    'EUR/USD': customSeries['EUR/USD-1h'] ?? oneHourPublicCandles ?? generateMarket('EUR/USD', '1h', 360 + tick),
  }), [customSeries, oneHourPublicCandles, tick]);
  const liveAnalyses = useMemo(() => PAIRS.map((item) => analyzeMarket(marketSeries[item], strategy, item, '1h')), [marketSeries, strategy]);
  const liveSignals = useMemo(
    () => isInitialPublicLoad ? [] : liveAnalyses.flatMap((item) => item.signal ? [item.signal] : []),
    [liveAnalyses, isInitialPublicLoad],
  );
  const history = useMemo(() => (isInitialPublicLoad ? [] : PAIRS.flatMap((item) => buildSignalHistory(marketSeries[item], strategy, item, '1h')))
    .sort((a, b) => b.signal.timestamp - a.signal.timestamp), [marketSeries, strategy, isInitialPublicLoad]);
  const dataKind: DataKind = isCsvActive ? 'csv' : publicCandles?.length ? 'biquote' : 'demo';
  const signalDataKind: DataKind = customNames['EUR/USD-1h']
    ? 'csv'
    : oneHourPublicCandles?.length ? 'biquote' : 'demo';
  // Signal center has its own source/readiness snapshot. Public and CSV modes never
  // fall through to generated candles; only the explicit demo branch below does.
  const signalCenterSeries = useMemo<Partial<Record<Timeframe, SignalCenterSeries>>>(() => {
    const frames: Partial<Record<Timeframe, SignalCenterSeries>> = {};
    const hasImportedSeries = Object.values(customSeries).some((items) => items.length > 0);
    for (const item of TIMEFRAMES) {
      const key = `${pair}-${item}`;
      const imported = customSeries[key];
      if (imported?.length) {
        frames[item] = {
          timeframe: item, candles: imported, status: 'ready', dataKind: 'csv', availableBars: imported.length,
          message: `Validated local CSV · ${customNames[key] ?? 'imported history'}`,
        };
        continue;
      }
      if (item === '2h') {
        frames[item] = {
          timeframe: item, candles: null, status: 'blocked', dataKind: null, availableBars: 0,
          message: 'H2 is blocked until a validated H2 CSV is imported; Biquote does not supply H2 and no resampling is used.',
        };
        continue;
      }
      // Importing one CSV must not silently turn every other interval into demo data.
      if (hasImportedSeries && !feedEnabled) {
        frames[item] = {
          timeframe: item, candles: null, status: 'unavailable', dataKind: null, availableBars: 0,
          message: 'No validated CSV is imported for this interval. Import it in Data sources; no demo or resampled substitute is used.',
        };
        continue;
      }
      if (!feedEnabled) {
        // This branch is reachable only after the user explicitly chooses demo mode.
        const generated = item === timeframe ? demoCandles : generateMarket(pair, item, 360 + tick);
        frames[item] = {
          timeframe: item, candles: generated, status: 'ready', dataKind: 'demo', availableBars: generated.length,
          message: 'Generated demo candles · explicit simulated mode, not live data or historical evidence.',
        };
        continue;
      }

      const selected = item === timeframe;
      const additional = selected ? undefined : signalCenterHistoryCache[item];
      const cached = publicCache[item];
      const realCandles = selected
        ? (publicCandles ?? cached?.candles ?? null)
        : (additional?.candles ?? cached?.candles ?? null);
      const availableBars = realCandles?.length ?? 0;
      const rawStatus: SignalCenterSeries['status'] = selected
        ? publicFeed.status
        : additional?.status ?? (cached?.candles?.length ? 'stale' : 'connecting');
      const status: SignalCenterSeries['status'] = availableBars && (rawStatus === 'error' || rawStatus === 'fallback') ? 'stale' : rawStatus;
      const message = selected
        ? availableBars
          ? publicFeed.message
          : publicFeed.status === 'fallback'
            ? 'Biquote public history is unavailable. Signal center does not use the Overview demo fallback.'
            : `Waiting for validated Biquote closed history. ${publicFeed.message} No demo is substituted in this view.`
        : additional?.error
          ? `${additional.error}${availableBars ? ' Showing retained validated candles as stale.' : ' No demo is substituted.'}`
          : availableBars
            ? `Validated Biquote closed history · ${status}.`
            : 'Waiting for validated Biquote closed history; no demo is substituted.';
      frames[item] = {
        timeframe: item, candles: realCandles, status, dataKind: availableBars ? 'biquote' : null, availableBars, message,
      };
    }
    return frames;
  }, [customSeries, customNames, feedEnabled, publicCandles, publicCache, publicFeed, signalCenterHistoryCache, demoCandles, pair, timeframe, tick]);
  const signalCenterSnapshot = useMemo(
    () => buildSignalCenterSnapshot(signalCenterSeries, strategy, pair),
    [signalCenterSeries, strategy, pair],
  );
  const signalCenterLiveSignals = signalCenterSnapshot.liveSignals;
  const signalCenterTrades = signalCenterSnapshot.trades;
  const signalCenterFrames = signalCenterSnapshot.frames;
  const signalCenterDataKinds = signalCenterSnapshot.dataKinds;
  const signalCenterDataKind = signalCenterSnapshot.dataKind;
  const notificationSignals = view === 'signals' ? signalCenterLiveSignals : liveSignals;
  const notificationsConnecting = view !== 'signals' && isInitialPublicLoad;
  const signalCenterConnecting = signalCenterFrames.some((frame) => frame.coverage === 'connecting');
  const signalCenterEvaluable = signalCenterFrames.some((frame) => frame.coverage === 'ready' || frame.coverage === 'no-setup');
  const sourceLabel = isInitialPublicLoad
    ? 'Biquote · connecting'
    : dataKind === 'csv'
      ? 'Imported CSV'
      : dataKind === 'biquote'
        ? 'Biquote · indicative mid'
        : feedEnabled ? 'Simulated fallback' : 'Simulated OHLC';
  const usingDemoData = dataKind === 'demo' && !isInitialPublicLoad;
  const synchronization = useSynchronizedSeries({
    baseCandles: candles,
    timeframe: timeframe === '1d' ? null : timeframe,
    source: dataKind,
    pair,
    customSeries,
    customNames,
  });
  const chartDataLabel = isInitialPublicLoad
    ? 'CONNECTING · NO MARKET DATA'
    : dataKind === 'biquote'
      ? `BIQUOTE · ${publicFeed.status.toUpperCase()}`
      : dataKind === 'csv' ? 'LOCAL CSV' : 'SIMULATED';
  const paper = usePaperTrading({
    candles,
    timeframe: timeframe === '1d' ? null : timeframe,
    quote: dataKind === 'biquote' ? publicFeed.quote : null,
    source: dataKind,
    synchronizedSeries: synchronization.series,
    feedStatus: publicFeed.status,
    active: autoScan && !isInitialPublicLoad,
  });
  const liveRuleFeed = useLiveRuleFeed();

  useEffect(() => {
    if (!autoScan || !usingDemoData) return;
    const timer = window.setInterval(() => {
      setTick((value) => value + 1);
      setLastUpdated(Date.now());
    }, 12000);
    return () => window.clearInterval(timer);
  }, [autoScan, usingDemoData]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  let topbarLabel = 'Demo data';
  let topbarTone = 'warning';
  if (view === 'live') {
    topbarLabel = liveRuleFeed.running ? `Public alerts · ${liveRuleFeed.quoteStatus}` : 'Public alerts · stopped';
    topbarTone = liveRuleFeed.running && liveRuleFeed.quoteStatus === 'live' ? 'live' : 'warning';
  } else if (view === 'paper') {
    topbarLabel = 'Paper lab · simulated';
  } else if (view === 'backtest') {
    topbarLabel = 'Historical research';
    topbarTone = 'neutral';
  } else if (view === 'signals') {
    topbarLabel = signalCenterDataKind === 'demo'
      ? 'Signal center · explicit demo'
      : signalCenterDataKind === 'csv'
        ? 'Signal center · local CSV'
        : signalCenterDataKind === 'mixed'
          ? 'Signal center · mixed sources'
          : signalCenterDataKind === 'biquote'
            ? signalCenterEvaluable ? 'Signal center · Biquote intervals' : 'Signal center · stale history'
            : signalCenterConnecting
              ? 'Signal center · connecting'
              : 'Signal center · no real history';
    topbarTone = signalCenterDataKind === 'biquote' && signalCenterEvaluable && autoScan ? 'live' : signalCenterDataKind === 'demo' ? 'warning' : 'neutral';
  } else if (isInitialPublicLoad) {
    topbarLabel = 'EURUSD · connecting';
    topbarTone = 'neutral';
  } else if (dataKind === 'csv') {
    topbarLabel = 'Local CSV';
    topbarTone = 'neutral';
  } else if (dataKind === 'biquote') {
    topbarTone = publicFeed.status === 'live' && autoScan ? 'live' : publicFeed.status === 'closed' ? 'neutral' : 'warning';
    topbarLabel = publicFeed.status === 'stale'
      ? 'EURUSD · stale data'
      : publicFeed.status === 'closed'
        ? 'EURUSD · market closed'
        : !autoScan
          ? 'Indicative · paused'
          : publicFeed.status === 'live'
            ? 'EURUSD · indicative live'
            : publicFeed.status === 'refreshing'
              ? 'EURUSD · refreshing'
              : 'EURUSD · connecting';
  } else if (feedEnabled) {
    topbarLabel = 'Demo fallback';
  }

  const scannerTimestamp = dataKind === 'biquote' ? publicFeed.updatedAt ?? lastUpdated : lastUpdated;
  const scannerStatus = view === 'signals'
    ? !autoScan
      ? 'Manual mode'
      : signalCenterDataKind === 'demo'
        ? 'Explicit demo scanner active'
        : signalCenterDataKind === 'csv'
          ? 'Local CSV intervals active'
          : signalCenterConnecting
            ? 'Connecting timeframe history'
            : signalCenterDataKind === 'biquote'
              ? signalCenterEvaluable ? 'Multi-timeframe public scan' : 'Stale or unavailable history'
              : 'No real timeframe history'
    : isInitialPublicLoad
      ? 'Connecting to Biquote'
      : !autoScan
        ? 'Manual mode'
        : dataKind === 'biquote'
        ? publicFeed.status === 'live' ? 'Public feed fresh' : `Public feed · ${publicFeed.status}`
        : dataKind === 'csv' ? 'Local CSV active' : feedEnabled ? 'Demo fallback active' : 'Demo scanner active';

  const navigate = (next: View) => {
    setView(next);
    setMobileNav(false);
    setNotificationsOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveStrategy = (next: StrategyConfig) => {
    setStrategy(next);
    localStorage.setItem('pipwise-strategy', JSON.stringify(next));
    setLastUpdated(Date.now());
  };

  const clearImportedSeries = () => {
    setCustomSeries({});
    setCustomNames({});
  };

  const importCsv = (imported: Candle[], fileName: string) => {
    // Retain other explicitly imported intervals so M5+H1 and M15+H4 can form
    // a real paired window. Public/demo source switches still clear every file.
    setCustomSeries((current) => ({ ...current, [seriesKey]: imported }));
    setCustomNames((current) => ({ ...current, [seriesKey]: fileName }));
    setFeedEnabled(false);
    setLastUpdated(Date.now());
    setToast(`${fileName} loaded for ${timeframe}. Other imported intervals are retained for synchronized rules.`);
  };

  const useDemo = () => {
    clearImportedSeries();
    setFeedEnabled(false);
    setLastUpdated(Date.now());
    setToast('Demo feed enabled for EUR/USD. No public market-data requests will be made.');
  };

  const selectPublicFeed = () => {
    clearImportedSeries();
    setFeedEnabled(true);
    setLastUpdated(Date.now());
    setToast('Requesting public EUR/USD data from Biquote. Market views will wait for a valid response; demo is used only after failure or explicit selection.');
  };

  const handleRefreshFeed = () => {
    if (!feedActive) return;
    refreshFeed();
    setToast('Refreshing public EUR/USD candles and quote from Biquote…');
  };

  const exportSignals = () => {
    const exportingSignalCenter = view === 'signals';
    if (!exportingSignalCenter && isInitialPublicLoad) {
      setToast('Public EUR/USD data is still connecting. No detector events are available to export yet.');
      return;
    }
    const exportTrades = exportingSignalCenter ? signalCenterTrades : history;
    const rows = exportTrades.map((trade) => {
      const source = exportingSignalCenter ? signalCenterDataKinds[trade.signal.timeframe] ?? 'unavailable' : signalDataKind;
      const coverage = exportingSignalCenter ? signalCenterFrames.find((frame) => frame.timeframe === trade.signal.timeframe)?.coverage ?? 'unavailable' : null;
      return [
        new Date(trade.signal.timestamp).toISOString(), trade.signal.pair, trade.signal.timeframe,
        trade.signal.direction, trade.signal.entry, trade.signal.stopLoss, trade.signal.takeProfit,
        trade.signal.confidence, trade.status, trade.pnlR.toFixed(4), source,
        ...(coverage ? [coverage] : []),
      ];
    });
    const header = ['time', 'pair', 'timeframe', 'side', 'entry', 'risk_reference', 'target', 'confidence', 'status', 'pnl_r', 'source', ...(exportingSignalCenter ? ['coverage'] : [])];
    const csv = [header.join(','), ...rows.map((row) => row.join(','))].join('\n');
    downloadText(csv, exportingSignalCenter ? 'pipwise-eurusd-signal-center-history.csv' : 'pipwise-eurusd-signal-history.csv');
    setToast(`${exportTrades.length} EUR/USD detector events exported with their ${exportingSignalCenter ? 'per-timeframe source and coverage' : 'data source'}.`);
  };

  // Overview and its notifications intentionally retain the original selected/H1 feed.
  const selectTrade = (trade: Trade) => setSelected({ signal: trade.signal, trade, dataKind: signalDataKind });
  const selectSignal = (signal: Signal) => {
    const trade = history.find((item) => item.signal.id === signal.id);
    setSelected({ signal, trade, dataKind: signalDataKind });
    setNotificationsOpen(false);
  };
  const selectSignalCenterTrade = (trade: Trade) => {
    const kind = signalCenterDataKinds[trade.signal.timeframe];
    if (!kind) {
      setToast('This interval has no validated source to inspect.');
      return;
    }
    setSelected({ signal: trade.signal, trade, dataKind: kind });
  };
  const selectSignalCenterSignal = (signal: Signal) => {
    const kind = signalCenterDataKinds[signal.timeframe];
    if (!kind) {
      setToast('This interval has no validated source to inspect.');
      return;
    }
    const trade = signalCenterTrades.find((item) => item.signal.id === signal.id);
    setSelected({ signal, trade, dataKind: kind });
    setNotificationsOpen(false);
  };

  return (
    <div className="app-shell">
      {mobileNav && <button className="mobile-nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? 'mobile-open' : ''}`}>
        <div className="sidebar-header"><Logo /><button className="mobile-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={19} /></button></div>
        <div className="workspace-switcher"><span className="workspace-avatar">FX</span><div><strong>EUR/USD workspace</strong><span>Public + local data</span></div><ChevronRight size={15} /></div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <span className="nav-section-label">WORKSPACE</span>
          {navigation.map((item) => (
            <button key={item.id} className={`nav-item ${view === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}>
              <item.icon size={18} /><span>{item.label}</span>
              {item.id === 'signals' && notificationSignals.length > 0 && <span className="nav-count">{notificationSignals.length}</span>}
              {item.id === 'live' && liveRuleFeed.unreadCount > 0 && <span className="nav-count">{liveRuleFeed.unreadCount}</span>}
              {item.id === 'paper' && paper.state.alarms.some((alarm) => !alarm.read) && <span className="nav-count">{paper.state.alarms.filter((alarm) => !alarm.read).length}</span>}
            </button>
          ))}
          <span className="nav-section-label nav-section-second">RESOURCES</span>
          <button className="nav-item" onClick={() => setInfoModal('methodology')}><BookOpen size={18} /><span>Methodology</span></button>
          <button className="nav-item" onClick={() => setInfoModal('docs')}><FileCode2 size={18} /><span>Data integration</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="scanner-card">
            <div className="scanner-card-heading">
              <span className={`scanner-pulse ${autoScan ? 'active' : ''}`}><Activity size={16} /></span>
              <div><strong>Auto scanner</strong><span>{view === 'signals' ? autoScan ? 'Multi-timeframe signal center' : 'Scanner paused' : isInitialPublicLoad ? 'Connecting to Biquote' : autoScan ? dataKind === 'biquote' ? 'Monitoring EUR/USD' : 'Demo scanner active' : 'Scanner paused'}</span></div>
              <Toggle checked={autoScan} onChange={setAutoScan} label="Toggle auto scanner" />
            </div>
            <div className="scanner-card-footer">
              <span><i className={autoScan && (view === 'signals' ? signalCenterDataKind === 'biquote' && signalCenterEvaluable : dataKind === 'biquote' && publicFeed.status === 'live') ? 'online' : ''} />{scannerStatus}</span>
              <small>{new Date(scannerTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
            </div>
          </div>
          <div className="sidebar-profile">
            <span className="profile-avatar">FX</span>
            <div><strong>EUR/USD only</strong><span>{view === 'signals' ? signalCenterDataKind === 'demo' ? 'Explicit demo · labeled per interval' : signalCenterDataKind === 'csv' ? 'CSV intervals · no demo gaps' : signalCenterConnecting ? 'Connecting · no demo substitution' : signalCenterDataKind === 'biquote' ? 'Biquote · per-interval history' : 'No real history · see coverage' : isInitialPublicLoad ? 'Connecting · no demo substitution' : dataKind === 'biquote' ? 'Biquote indicative' : dataKind === 'csv' ? 'Local CSV' : 'Demo environment'}</span></div>
            <Settings2 size={16} />
          </div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={20} /></button>
            <span className="breadcrumb-root">Workspace</span><ChevronRight size={14} /><strong>{viewLabels[view]}</strong>
          </div>
          <div className="topbar-actions">
            <span className={`environment-badge ${topbarTone}`} title={view === 'live' ? 'Independent public partial signal feed; no demo substitution and no broker orders.' : view === 'signals' ? 'Independent multi-timeframe original-detector snapshot. Each interval keeps its own source and readiness; no public-history demo substitution.' : view === 'paper' ? 'Paper positions and alarms are simulated; no broker orders are sent.' : view === 'backtest' ? 'Independent simulations use validated Biquote or CSV closes only; generated demo candles are excluded.' : dataKind === 'csv' ? 'Imported local CSV data' : publicFeed.message}>
              {view === 'live' || view === 'signals' ? <Radio size={14} /> : view === 'paper' || view === 'backtest' ? <FlaskConical size={14} /> : isInitialPublicLoad || dataKind === 'biquote' ? <Radio size={14} /> : dataKind === 'csv' ? <Database size={14} /> : <FlaskConical size={14} />}
              {topbarLabel}
            </span>
            <button className="icon-button topbar-help" onClick={() => setInfoModal('methodology')} aria-label="Help and methodology"><CircleHelp size={19} /></button>
            <div className="notification-wrap">
              <button className="icon-button" onClick={() => setNotificationsOpen((open) => !open)} aria-label="Open signal notifications" aria-expanded={notificationsOpen}>
                <Bell size={19} />{notificationSignals.length > 0 && <i className="notification-dot" />}
              </button>
              {notificationsOpen && (
                <div className="notification-popover">
                  <div className="notification-header"><div><strong>Signal notifications</strong><span>{view === 'signals' ? 'Signal center · every qualifying interval' : 'Latest closed-candle detector events'}</span></div><button className="icon-button subtle" onClick={() => setNotificationsOpen(false)}><X size={15} /></button></div>
                  {notificationsConnecting ? <div className="notification-empty">Connecting to Biquote. No detector events are shown yet.</div> : notificationSignals.length ? notificationSignals.map((signal) => {
                    const kind = view === 'signals' ? signalCenterDataKinds[signal.timeframe] : signalDataKind;
                    return (
                      <button key={signal.id} className="notification-item" onClick={() => view === 'signals' ? selectSignalCenterSignal(signal) : selectSignal(signal)}>
                        <span className={`notification-direction ${signal.direction.toLowerCase()}`}>{signal.direction === 'BUY' ? 'B' : 'S'}</span>
                        <span><strong>{signal.pair} · {signal.direction}</strong><small>{signal.timeframe} · {signal.confidence}% confidence · {kind ?? 'unavailable'}</small></span><ChevronRight size={14} />
                      </button>
                    );
                  }) : <div className="notification-empty">{view === 'signals' ? 'No current setups. Check Timeframe coverage for connecting, warming, stale, unavailable, or blocked history.' : 'No new setups. The scanner is still watching EUR/USD.'}</div>}
                  <div className="notification-footer">{notificationsConnecting ? 'Connecting · no market data' : view === 'signals' ? `${signalCenterDataKind === 'mixed' ? 'Mixed labeled sources' : signalCenterDataKind === 'unavailable' ? 'No usable history' : signalCenterDataKind === 'biquote' ? 'Biquote history' : signalCenterDataKind === 'csv' ? 'Local CSV data' : 'Explicit simulated data'} · per-interval provenance` : signalDataKind === 'biquote' ? 'Biquote indicative data' : signalDataKind === 'csv' ? 'Local CSV data' : 'Simulated data'} · Not trading advice</div>
                </div>
              )}
            </div>
            <span className="topbar-divider" />
            <a className="button secondary export-button" href="/downloads/Pipwise_72_Rule_Research_EA.mq5" download aria-label="Download MQ5 Expert Advisor source" title="Download MQ5 Expert Advisor source — compilation and testing required"><FileCode2 size={15} />MQ5 EA</a>
            <button className="button secondary export-button" onClick={exportSignals}><Download size={15} />Export</button>
            <span className="topbar-avatar">FX</span>
          </div>
        </header>

        <main className="main-content">
          {isInitialPublicLoad && view !== 'data' && view !== 'backtest' && view !== 'live' && view !== 'signals' && (
            <PublicFeedLoading onDemo={useDemo} onData={() => navigate('data')} />
          )}
          {!isInitialPublicLoad && view === 'overview' && (
            <Overview
              pair={pair} timeframe={timeframe} candles={candles} analysis={analysis} strategy={strategy}
              recentTrades={history} liveSignals={liveSignals} autoScan={autoScan}
              sourceLabel={sourceLabel} dataKind={dataKind} feed={publicFeed}
              quote={dataKind === 'biquote' ? publicFeed.quote : null}
              onPairChange={setPair} onTimeframeChange={setTimeframe} onToggleScan={() => setAutoScan((value) => !value)}
              onNavigate={navigate} onSelectTrade={selectTrade} onSelectSignal={selectSignal} onExpandChart={() => setChartExpanded(true)}
            />
          )}
          {view === 'signals' && (
            <SignalsView
              trades={signalCenterTrades} liveSignals={signalCenterLiveSignals} autoScan={autoScan} strategy={strategy}
              dataKind={signalCenterDataKind} frames={signalCenterFrames}
              onToggleScan={() => setAutoScan((value) => !value)} onSelectTrade={selectSignalCenterTrade}
              onSelectSignal={selectSignalCenterSignal} onNavigate={navigate}
            />
          )}
          {view === 'live' && <LiveRuleFeedView controller={liveRuleFeed} />}
          {view === 'backtest' && <BacktestView onNotify={setToast} />}
          {!isInitialPublicLoad && view === 'paper' && <PaperLabView paper={paper} timeframe={timeframe === '1d' ? null : timeframe} onTimeframeChange={setTimeframe} historyLength={candles.length} source={dataKind} sourceLabel={sourceLabel} feedStatus={publicFeed.status} synchronization={synchronization} />}
          {!isInitialPublicLoad && view === 'strategy' && <StrategyView strategy={strategy} onSave={saveStrategy} pair={pair} timeframe={timeframe} candles={candles} sourceLabel={sourceLabel} onNotify={setToast} />}
          {view === 'data' && (
            <DataSourcesView
              sourceLabel={sourceLabel} timeframe={timeframe} onTimeframeChange={setTimeframe} fileName={customNames[seriesKey] ?? ''} autoScan={autoScan} feed={publicFeed}
              feedEnabled={feedEnabled} feedActive={feedActive} dataKind={dataKind} isInitialPublicLoad={isInitialPublicLoad}
              onToggleScan={() => setAutoScan((value) => !value)} onImport={importCsv}
              onTemplate={() => { downloadText(createCsvTemplate(), 'pipwise-eurusd-candle-template.csv'); setToast('EUR/USD CSV template downloaded.'); }}
              onDocs={() => setInfoModal('docs')} onNotify={setToast}
              onFeedEnabledChange={(enabled) => enabled ? selectPublicFeed() : useDemo()}
              onRefreshFeed={handleRefreshFeed}
            />
          )}
          <footer className="app-footer">
            <span><ShieldCheck size={14} />Rule-based analysis, not financial advice.</span>
            <span>Pipwise v1.3 · {view === 'live' ? 'Public partial alerts · signal only' : view === 'signals' ? `Signal center · ${signalCenterDataKind === 'mixed' ? 'mixed labeled sources' : signalCenterDataKind === 'unavailable' ? 'no usable history' : signalCenterDataKind === 'demo' ? 'explicit simulated data' : signalCenterDataKind === 'csv' ? 'imported CSV intervals' : 'Biquote intervals'}` : view === 'paper' ? 'Paper lab · simulated only' : view === 'backtest' ? 'Biquote/CSV history only · simulated fills' : isInitialPublicLoad ? 'Connecting to Biquote' : dataKind === 'biquote' ? 'Biquote indicative feed' : dataKind === 'csv' ? 'Local CSV' : 'Demo environment'}</span>
          </footer>
        </main>
      </div>

      {selected && <SignalModal signal={selected.signal} trade={selected.trade} dataKind={selected.dataKind} onClose={() => setSelected(null)} />}
      {chartExpanded && !isInitialPublicLoad && (
        <Modal title={`${pair} market structure`} eyebrow={`EXPANDED CHART · ${chartDataLabel}`} onClose={() => setChartExpanded(false)} wide>
          <div className="expanded-chart-summary">
            <div><strong>{formatPrice(dataKind === 'biquote' && publicFeed.quote ? publicFeed.quote.mid : candles[candles.length - 1].close, pair)}</strong><span>{pair} · {timeframe}</span></div>
            <span className="demo-chip">{chartDataLabel}</span>
          </div>
          <CandleChart candles={candles} pair={pair} fastPeriod={strategy.fastEma} slowPeriod={strategy.slowEma} signal={analysis.signal} expanded />
        </Modal>
      )}
      {infoModal === 'docs' && (
        <Modal title="EUR/USD data integration" eyebrow="PUBLIC FEED & FALLBACKS" onClose={() => setInfoModal(null)} wide>
          <div className="docs-content">
            <p>The dashboard can request EUR/USD directly from Biquote’s public REST API. No API key, account, or credential is stored. Requests go from your browser to Biquote, so that provider can see your IP address and requested symbol.</p>
            <pre><code>{`GET https://biquote.io/api/EURUSD/ohlc?interval=1h&limit=360\nGET https://biquote.io/api/EURUSD?allowStale=true`}</code></pre>
            <h3>How the integration protects signal quality</h3>
            <ol>
              <li><span>1</span><p><strong>Closed candles only.</strong> Bars marked <code>isOpen: true</code> are excluded. Detector signals never use the unfinished candle.</p></li>
              <li><span>2</span><p><strong>Validated input.</strong> OHLC ranges, timestamps, symbol, numeric fields, and minimum history are checked before data reaches the indicator engine.</p></li>
              <li><span>3</span><p><strong>Explicit freshness.</strong> <code>stale</code>, <code>quoteAgeSeconds</code>, and <code>marketState</code> determine whether the UI shows indicative live, closed, or stale data.</p></li>
              <li><span>4</span><p><strong>Honest fallback.</strong> Initial network/validation failures show labeled demo candles. After a successful connection, a failed refresh keeps the last real candles labeled stale instead of replacing them with demo data.</p></li>
            </ol>
            <div className="risk-note"><ShieldCheck size={18} /><p>Biquote describes its prices as indicative MT5/CFD mid quotes, not exchange-official or executable prices. Forex volume is zero, so chart activity uses tick volume. Historical rule tests accept validated Biquote or CSV closes with simulated fills; generated demo candles are excluded. Actual reachability depends on your browser, network, CORS, and the third-party service’s availability and terms.</p></div>
          </div>
        </Modal>
      )}
      {infoModal === 'methodology' && (
        <Modal title="How the detector works" eyebrow="METHODOLOGY & RISK" onClose={() => setInfoModal(null)} wide>
          <div className="docs-content">
            <p>Every signal is calculated from closed candles. A setup must pass trend, momentum, confirmation, and confidence rules at the same candle close.</p>
            <div className="methodology-grid">
              <div><Activity size={19} /><h3>1. Trend</h3><p>For buys, price and the fast EMA must be above the slow EMA. Sells require the inverse alignment.</p></div>
              <div><Radio size={19} /><h3>2. Momentum</h3><p>RSI must pass your bullish or bearish threshold without entering the extreme 72/28 rejection zone.</p></div>
              <div><SlidersHorizontal size={19} /><h3>3. Confirmation</h3><p>The MACD histogram must match the setup direction. Confidence measures rule strength, not win probability.</p></div>
              <div><ShieldCheck size={19} /><h3>4. Risk</h3><p>Risk-reference distance is ATR × your multiplier and is used for sizing, not a stop exit. Target distance is that reference distance × your reward/risk setting.</p></div>
            </div>
            <h3>Catalogue backtest assumptions</h3>
            <ul className="docs-list">
              <li>Each of the 72 rows is an independent simulation, not a combined portfolio; blocked and not-applicable rows remain visible.</li>
              <li>Entries use the signal candle’s close plus explicit slippage; only later candles can produce an exit.</li>
              <li>Stop levels are risk-sizing references, not automatic exits; maxBars/time expiration is disabled. A target may close even if the stop level is touched in the same candle. Unresolved positions remain open and are marked at each close.</li>
              <li>Configured round-trip costs and slippage are included, but fills remain simulated. Session-cutoff bars use labeled conservative approximations because OHLC cannot reconstruct their intrabar sequence.</li>
              <li>Only validated Biquote or CSV history is accepted. Generated demo candles, fictional period labels, and automatic demo substitution are excluded.</li>
            </ul>
            <div className="risk-note"><CircleHelp size={18} /><p>FOREX trading involves substantial risk. This software is for research and education, not personalized financial advice. Past, indicative, or simulated performance does not guarantee future results.</p></div>
          </div>
        </Modal>
      )}
      {toast && <div className="toast" role="status"><CheckCircle2 size={18} /><span>{toast}</span><button onClick={() => setToast('')} aria-label="Dismiss notification"><X size={15} /></button></div>}
    </div>
  );
}
