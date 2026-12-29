import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CircleAlert,
  Database,
  Download,
  FileSpreadsheet,
  Info,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { Candle } from '../types';
import { parseCandleCsv } from '../lib/market';
import { BiquoteEurusdProvider } from '../lib/providers';
import {
  getHistoricalSeriesStats,
  runCatalogComparison,
  validateHistoricalCandles,
  validateSynchronizedHistoricalSeries,
  type CatalogBacktestResult,
  type CatalogBacktestSource,
} from '../lib/catalogBacktest';
import { DEFAULT_PAPER_SETTINGS, validatePaperSettings, type PaperSettings } from '../lib/paperTrading';
import { RULE_CATALOG, RULE_TIMEFRAMES, getRuleDefinition, getSynchronizedTimeframeRequirement, ruleTimeframeLabel, type RuleTimeframe } from '../lib/ruleCatalog';
import { RULE_MINIMUM_BARS, type SynchronizedSeries } from '../lib/ruleEngine';
import { formatPrice } from '../lib/format';
import EquityChart from './EquityChart';
import { DirectionBadge, EmptyState } from './ui';

const provider = new BiquoteEurusdProvider();
const RULE_IDS = RULE_CATALOG.map((rule) => rule.id);
const INITIAL_SETTINGS: PaperSettings = { ...DEFAULT_PAPER_SETTINGS, maxOpenPositions: 1 };

interface CompanionState {
  candles: Candle[];
  fileName: string;
  loadedAt: number | null;
  error: string;
}
const EMPTY_COMPANION: CompanionState = { candles: [], fileName: '', loadedAt: null, error: '' };

const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
const signedMoney = (value: number) => `${value >= 0 ? '+' : ''}${money(value)}`;
const formatUtc = (timestamp: number | null) => timestamp === null ? '—' : `${new Intl.DateTimeFormat('en-US', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
}).format(timestamp)} UTC`;
const csvCell = (value: unknown) => {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

function downloadCsv(name: string, headers: string[], rows: unknown[][]) {
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function resultStatus(result: CatalogBacktestResult) {
  if (result.status === 'not-applicable') return { label: 'N/A HERE', className: 'neutral' };
  if (result.status === 'blocked') return { label: 'BLOCKED', className: 'blocked' };
  if (result.evaluation === 'approximation') return { label: 'APPROX.', className: 'approximation' };
  if (!result.totalTrades && !result.openTrades) return { label: 'NO TRADES', className: 'neutral' };
  return { label: 'COMPLETED', className: 'ready' };
}

export default function BacktestView({ onNotify }: { onNotify: (message: string) => void }) {
  const [source, setSource] = useState<CatalogBacktestSource>('biquote');
  const [timeframe, setTimeframe] = useState<RuleTimeframe>('1h');
  const [settings, setSettings] = useState<PaperSettings>(INITIAL_SETTINGS);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [companion, setCompanion] = useState<CompanionState>(EMPTY_COMPANION);
  const [fileName, setFileName] = useState('');
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [loadId, setLoadId] = useState(0);
  const [selectedRule, setSelectedRule] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('ALL');
  const inputRef = useRef<HTMLInputElement>(null);
  const synchronizedInputRef = useRef<HTMLInputElement>(null);
  const requirement = getSynchronizedTimeframeRequirement(timeframe);

  const settingsError = validatePaperSettings(settings);
  const seriesError = useMemo(() => candles.length ? validateHistoricalCandles(candles, timeframe) : '', [candles, timeframe]);
  const synchronized = useMemo<SynchronizedSeries | null>(() => {
    if (!requirement || !companion.candles.length) return null;
    return {
      candles: companion.candles,
      timeframe: requirement.higherTimeframe,
      label: companion.fileName || `Biquote EURUSD ${requirement.higherTimeframe} limit=1000`,
    };
  }, [requirement, companion.candles, companion.fileName]);
  const synchronizationError = useMemo(() => {
    if (!requirement || !candles.length) return '';
    if (companion.error) return companion.error;
    if (!synchronized) return `Rule ${requirement.ruleId} requires a synchronized completed ${requirement.higherTimeframe} series and remains blocked.`;
    const startIndex = Math.max(1, (RULE_MINIMUM_BARS[requirement.ruleId] ?? 2) - 1);
    return validateSynchronizedHistoricalSeries(candles, timeframe, synchronized, requirement.ruleId, startIndex) ?? '';
  }, [requirement, candles, timeframe, companion.error, synchronized]);
  const results = useMemo(() => {
    if (!candles.length || settingsError || seriesError) return [];
    return runCatalogComparison(candles, timeframe, settings, source, RULE_IDS, synchronized);
  }, [candles, timeframe, settings, source, seriesError, settingsError, synchronized, loadId]);
  const stats = useMemo(() => getHistoricalSeriesStats(candles, timeframe), [candles, timeframe]);
  const synchronizedStats = useMemo(() => synchronized ? getHistoricalSeriesStats(synchronized.candles, synchronized.timeframe) : null, [synchronized]);
  const selectedResult = results.find((result) => result.ruleId === selectedRule)
    ?? results.find((result) => result.status === 'ok')
    ?? results[0]
    ?? null;
  const filteredResults = useMemo(() => results.filter((result) => {
    const rule = getRuleDefinition(result.ruleId);
    const matchesQuery = `${result.ruleId} ${result.ruleName} ${rule?.category ?? ''}`.toLowerCase().includes(query.toLowerCase());
    const matchesFilter = filter === 'ALL'
      || filter === 'COMPLETED' && result.status === 'ok'
      || filter === 'BLOCKED' && result.status !== 'ok'
      || filter === 'TRADES' && result.totalTrades > 0
      || filter === 'OPEN' && result.openTrades > 0;
    return matchesQuery && matchesFilter;
  }), [results, query, filter]);

  const clearData = () => {
    setCandles([]);
    setCompanion(EMPTY_COMPANION);
    setFileName('');
    setLoadedAt(null);
    setError('');
    setLoading(false);
  };

  useEffect(() => {
    if (source !== 'biquote') return;
    let cancelled = false;
    let timedOut = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 12000);
    setLoading(true);
    setError('');
    setCandles([]);
    setCompanion(EMPTY_COMPANION);
    setLoadedAt(null);
    setFileName('');

    const load = async () => {
      try {
        const [baseResult, companionResult] = await Promise.allSettled([
          provider.getHistory(timeframe, 1000, controller.signal),
          requirement ? provider.getHistory(requirement.higherTimeframe, 1000, controller.signal) : Promise.resolve(null),
        ]);
        if (baseResult.status === 'rejected') throw baseResult.reason;
        const history = baseResult.value;
        const validationError = validateHistoricalCandles(history.candles, timeframe);
        if (validationError) throw new Error(validationError);
        if (cancelled) return;
        const loadedAt = Date.now();

        if (requirement) {
          if (companionResult.status === 'fulfilled' && companionResult.value) {
            const candidate: SynchronizedSeries = {
              candles: companionResult.value.candles,
              timeframe: requirement.higherTimeframe,
              label: `Biquote EURUSD ${requirement.higherTimeframe} limit=1000`,
            };
            const startIndex = Math.max(1, (RULE_MINIMUM_BARS[requirement.ruleId] ?? 2) - 1);
            const companionError = validateHistoricalCandles(candidate.candles, candidate.timeframe)
              ?? validateSynchronizedHistoricalSeries(history.candles, timeframe, candidate, requirement.ruleId, startIndex)
              ?? '';
            setCompanion({ candles: candidate.candles, fileName: '', loadedAt, error: companionError });
          } else {
            const reason = companionResult.status === 'rejected' ? companionResult.reason : new Error('No response');
            const detail = reason instanceof Error ? reason.message : String(reason);
            setCompanion({
              ...EMPTY_COMPANION,
              loadedAt,
              error: `Synchronized ${requirement.higherTimeframe} request failed for Rule ${requirement.ruleId}: ${detail}${detail.endsWith('.') ? '' : '.'} Other rule results remain available; this rule stays blocked.`,
            });
          }
        }
        setCandles(history.candles);
        setLoadedAt(loadedAt);
      } catch (reason) {
        if (cancelled) return;
        const detail = timedOut
          ? 'Biquote timed out after 12 seconds.'
          : reason instanceof Error ? reason.message : String(reason);
        setError(`${detail}${detail.endsWith('.') ? '' : '.'}${reason instanceof TypeError ? ' Check browser network access and CORS.' : ''}`);
        setCandles([]);
        setCompanion(EMPTY_COMPANION);
        setLoadedAt(null);
      } finally {
        if (!cancelled) setLoading(false);
        window.clearTimeout(timeout);
      }
    };
    void load();
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [source, timeframe, loadId, requirement]);

  const changeSource = (next: CatalogBacktestSource) => {
    if (next === source) return;
    clearData();
    setSource(next);
  };

  const changeTimeframe = (next: RuleTimeframe) => {
    if (next === timeframe) return;
    clearData();
    setTimeframe(next);
  };

  const importCsv = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    setError('');
    try {
      const imported = parseCandleCsv(await file.text());
      const validationError = validateHistoricalCandles(imported, timeframe);
      if (validationError) throw new Error(validationError);
      let pairError = '';
      if (requirement && companion.candles.length) {
        const candidate: SynchronizedSeries = { candles: companion.candles, timeframe: requirement.higherTimeframe, label: companion.fileName };
        const startIndex = Math.max(1, (RULE_MINIMUM_BARS[requirement.ruleId] ?? 2) - 1);
        pairError = validateSynchronizedHistoricalSeries(imported, timeframe, candidate, requirement.ruleId, startIndex) ?? '';
        setCompanion((current) => ({ ...current, error: pairError }));
      }
      setCandles(imported);
      setFileName(file.name);
      setLoadedAt(Date.now());
      onNotify(pairError
        ? `${file.name} validated as base data, but Rule ${requirement?.ruleId} remains blocked: ${pairError}`
        : `${file.name} validated: ${imported.length} closed ${timeframe} candles. Results use local data only.`);
    } catch (reason) {
      clearData();
      setError(reason instanceof Error ? reason.message : 'The CSV could not be imported.');
    } finally {
      setImporting(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const importSynchronizedCsv = async (file: File | undefined) => {
    if (!file || !requirement) return;
    setImporting(true);
    try {
      const imported = parseCandleCsv(await file.text());
      const validationError = validateHistoricalCandles(imported, requirement.higherTimeframe);
      if (validationError) throw new Error(validationError);
      const candidate: SynchronizedSeries = { candles: imported, timeframe: requirement.higherTimeframe, label: file.name };
      const startIndex = Math.max(1, (RULE_MINIMUM_BARS[requirement.ruleId] ?? 2) - 1);
      const alignmentError = candles.length
        ? validateSynchronizedHistoricalSeries(candles, timeframe, candidate, requirement.ruleId, startIndex) ?? ''
        : '';
      setCompanion({ candles: imported, fileName: file.name, loadedAt: Date.now(), error: alignmentError });
      onNotify(alignmentError
        ? `${file.name} was retained, but Rule ${requirement.ruleId} remains blocked: ${alignmentError}`
        : `${file.name} validated as the synchronized ${requirement.higherTimeframe} pair for Rule ${requirement.ruleId}.`);
    } catch (reason) {
      setCompanion({ ...EMPTY_COMPANION, error: reason instanceof Error ? reason.message : 'The synchronized CSV could not be imported.' });
    } finally {
      setImporting(false);
      if (synchronizedInputRef.current) synchronizedInputRef.current.value = '';
    }
  };

  const run = () => {
    if (settingsError || seriesError) return;
    setLoadId((value) => value + 1);
    if (source === 'csv' && candles.length) onNotify(`Recalculated 72 independent rule tests on ${candles.length} local closed candles.`);
  };

  const exportComparison = () => {
    if (!results.length || !selectedResult) return;
    const rows = results.map((result) => [
      result.ruleId, result.ruleName, getRuleDefinition(result.ruleId)?.category, result.timeframe, result.source,
      fileName || `Biquote EURUSD ${timeframe} limit=1000`, formatUtc(loadedAt), stats.gapCount, stats.backfilledCount,
      result.evaluation, result.status, result.reason, result.candles, result.barsProcessed, result.totalTrades,
      result.openTrades, result.initialBalance, result.realizedBalance, result.unrealizedPnl, result.finalBalance,
      result.netPnl, result.netReturn, result.winRate, result.profitFactor, result.maxDrawdown, result.expectancyR,
      result.sessionBoundaryBars, result.sessionApproximateExits, formatUtc(result.dataStartTime), formatUtc(result.dataEndTime),
      result.synchronizedTimeframe ?? '', result.synchronizedTimeframe ? result.synchronizedCandles : '',
      result.synchronizedLabel ?? '', formatUtc(result.synchronizedDataStartTime), formatUtc(result.synchronizedDataEndTime),
      settings.riskPercent, settings.costPips, settings.slippagePips,
    ]);
    downloadCsv(`pipwise-${source}-${timeframe}-72-rule-comparison.csv`, [
      'rule_id', 'rule_name', 'category', 'timeframe', 'source', 'source_file_or_request', 'loaded_at_utc',
      'gap_count', 'backfilled_count', 'evaluation', 'status', 'reason', 'closed_candles',
      'bars_processed', 'closed_trades', 'open_trades', 'initial_balance', 'realized_balance', 'unrealized_pnl',
      'final_equity', 'net_pnl', 'net_return_pct', 'win_rate_pct', 'profit_factor', 'max_drawdown_pct', 'expectancy_r',
      'session_boundary_bars', 'session_approximate_exits', 'data_start_open_utc', 'data_end_close_utc',
      'synchronized_timeframe', 'synchronized_closed_candles', 'synchronized_source', 'synchronized_start_open_utc', 'synchronized_end_close_utc',
      'risk_percent', 'round_trip_cost_pips', 'slippage_pips_per_fill',
    ], rows);
    onNotify('Exported 72 independent rule results with source, range, costs, and blocked reasons. This is not a combined portfolio.');
  };

  const exportTrades = () => {
    if (!selectedResult?.trades.length) return;
    const rows = selectedResult.trades.map((trade) => [
      trade.ruleId, trade.ruleName, trade.direction, trade.source, trade.timeframe, formatUtc(trade.entryTime),
      formatUtc(trade.exitTime), trade.entry, trade.stopLoss, trade.takeProfit, trade.exitPrice, trade.status,
      trade.exitReason, trade.pnl, trade.pnlPips, trade.pnlR, trade.balanceAfter, trade.approximation,
    ]);
    downloadCsv(`pipwise-rule-${selectedResult.ruleId}-${timeframe}-closed-trades.csv`, [
      'rule_id', 'rule_name', 'side', 'source', 'timeframe', 'entry_time_utc', 'exit_time_utc', 'entry', 'risk_reference',
      'target', 'exit', 'status', 'exit_reason', 'realized_pnl', 'pnl_pips', 'pnl_r', 'balance_after', 'rule_approximation',
    ], rows);
    onNotify(`Exported ${rows.length} closed simulated trades for rule ${selectedResult.ruleId}; open-position marks are not included.`);
  };

  const completed = results.filter((result) => result.status === 'ok').length;
  const blocked = results.filter((result) => result.status === 'blocked').length;
  const notApplicable = results.filter((result) => result.status === 'not-applicable').length;
  const withTrades = results.filter((result) => result.totalTrades > 0 || result.openTrades > 0).length;

  return (
    <div className="view backtest-view catalog-backtest-view">
      <div className="page-heading">
        <div><span className="eyebrow">CAUSAL CATALOGUE RESEARCH</span><h1>Historical rule backtests</h1><p>Seventy-two independent closed-candle simulations using Biquote or your CSV—never generated market history.</p></div>
        <div className="page-actions">
          <button className="button secondary" disabled={!results.length} onClick={exportComparison}><Download size={16} />Export comparison</button>
          <button className="button primary" disabled={loading || importing || Boolean(settingsError) || Boolean(seriesError) || source === 'csv' && !candles.length} onClick={run}><Play size={16} />{loading ? 'Contacting Biquote…' : source === 'biquote' ? 'Reload & run' : 'Run again'}</button>
        </div>
      </div>

      <div className="backtest-disclaimer"><ShieldCheck size={17} /><span><strong>Independent simulations, not a portfolio or proof of profitability.</strong> Each rule starts with the same balance and trades alone. Numeric and approximate evaluators are research drafts; blocked and not-applicable rows remain visible. Fills include your cost/slippage assumptions but are not broker executions.</span></div>

      <section className="card backtest-config catalog-config">
        <div className="config-field"><label htmlFor="history-source">History source</label><select id="history-source" value={source} onChange={(event) => changeSource(event.target.value as CatalogBacktestSource)}><option value="biquote">Biquote closed OHLC</option><option value="csv">Local CSV history</option></select></div>
        <div className="config-field"><label htmlFor="backtest-timeframe">Candle interval</label><select id="backtest-timeframe" value={timeframe} onChange={(event) => changeTimeframe(event.target.value as RuleTimeframe)}>{RULE_TIMEFRAMES.map((item) => <option key={item} value={item}>{ruleTimeframeLabel(item)}{item === '2h' ? ' · data required' : ''}</option>)}</select></div>
        <div className="config-field balance-field"><label htmlFor="starting-balance">Starting balance / rule</label><div className="input-prefix"><span>$</span><input id="starting-balance" type="number" min="100" step="1000" value={settings.startingBalance} onChange={(event) => setSettings({ ...settings, startingBalance: Number(event.target.value) })} /></div></div>
        <div className="config-field"><label htmlFor="backtest-risk">Risk / trade %</label><input id="backtest-risk" type="number" min="0.1" max="5" step="0.1" value={settings.riskPercent} onChange={(event) => setSettings({ ...settings, riskPercent: Number(event.target.value) })} /></div>
        <div className="config-field"><label htmlFor="backtest-cost">Round-trip cost (pips)</label><input id="backtest-cost" type="number" min="0" max="20" step="0.1" value={settings.costPips} onChange={(event) => setSettings({ ...settings, costPips: Number(event.target.value) })} /></div>
        <div className="config-field"><label htmlFor="backtest-slippage">Slippage / fill (pips)</label><input id="backtest-slippage" type="number" min="0" max="10" step="0.1" value={settings.slippagePips} onChange={(event) => setSettings({ ...settings, slippagePips: Number(event.target.value) })} /></div>
        {source === 'csv' && <div className="config-field catalog-file-field"><label>Base {timeframe} file</label><input ref={inputRef} type="file" accept=".csv,text/csv" hidden onChange={(event) => void importCsv(event.target.files?.[0])} /><button className="button secondary" disabled={importing} onClick={() => inputRef.current?.click()}><Upload size={15} />{importing ? 'Validating…' : fileName || `Choose ${timeframe} CSV`}</button></div>}
        {source === 'csv' && requirement && <div className="config-field catalog-file-field"><label>Synchronized {requirement.higherTimeframe} · R{requirement.ruleId}</label><input ref={synchronizedInputRef} type="file" accept=".csv,text/csv" hidden onChange={(event) => void importSynchronizedCsv(event.target.files?.[0])} /><button className="button secondary" disabled={importing} onClick={() => synchronizedInputRef.current?.click()}><Upload size={15} />{importing ? 'Validating…' : companion.fileName || `Choose ${requirement.higherTimeframe} CSV`}</button></div>}
      </section>
      {(settingsError || seriesError) && <div className="form-error" role="alert"><Info size={15} />{settingsError || seriesError}</div>}

      <section className={`card historical-data-status ${error ? 'error' : loading ? 'loading' : candles.length ? 'ready' : ''}`} aria-live="polite">
        <span className="historical-data-icon">{error ? <CircleAlert size={20} /> : source === 'biquote' ? <Radio size={20} /> : <FileSpreadsheet size={20} />}</span>
        <div>
          <strong>{error ? 'Historical data unavailable — no results shown' : loading ? `Requesting closed Biquote ${timeframe}${requirement ? ` + synchronized ${requirement.higherTimeframe}` : ''} candles…` : candles.length ? `${candles.length} validated closed ${timeframe} candles` : 'Choose a local historical CSV'}</strong>
          <p>{error ? `${error} Demo candles are never substituted into this backtest.` : loading ? 'The unfinished bar is excluded. Previous results are cleared while the new request is pending.' : candles.length ? `${source === 'biquote' ? 'Biquote rolling window' : fileName} · loaded ${formatUtc(loadedAt)} · first open ${formatUtc(stats.firstOpenTime)} · last close ${formatUtc(stats.lastCloseTime)}` : 'The file stays in your browser. Its timestamps must match the selected interval; at least 60 closed rows are required.'}</p>
          {candles.length > 0 && !error && <small>{stats.gapCount} timestamp gaps retained · {stats.backfilledCount} provider-backfilled bars · indicators remain bar-based · actual range shown above, not a fictional 1M/3M/6M period</small>}
        </div>
        <span className="demo-chip">{error ? 'FEED FAILURE' : loading ? 'LOADING' : candles.length ? source === 'biquote' ? 'BIQUOTE RESPONSE' : 'LOCAL HISTORY' : 'NO DATA'}</span>
      </section>

      {requirement && candles.length > 0 && !error && <section className={`card historical-data-status ${synchronizationError ? 'error' : synchronized ? 'ready' : 'loading'}`} aria-live="polite">
        <span className="historical-data-icon">{synchronizationError ? <CircleAlert size={20} /> : <Database size={20} />}</span>
        <div>
          <strong>{synchronizationError ? `Synchronized ${requirement.higherTimeframe} unavailable — Rule ${requirement.ruleId} blocked` : synchronized ? `${synchronized.candles.length} validated closed ${requirement.higherTimeframe} candles for Rule ${requirement.ruleId}` : `Synchronized ${requirement.higherTimeframe} required for Rule ${requirement.ruleId}`}</strong>
          <p>{synchronizationError || (synchronized ? `${synchronized.label} · loaded ${formatUtc(companion.loadedAt)} · first open ${formatUtc(synchronizedStats?.firstOpenTime ?? null)} · last close ${formatUtc(synchronizedStats?.lastCloseTime ?? null)}` : source === 'csv' ? 'Choose the paired higher-timeframe CSV above. Other independent rule results remain available.' : 'Loading the paired Biquote window; no generated substitute will be used.')}</p>
          {synchronized && !synchronizationError && <small>Completed-bar alignment enforced at every simulated {timeframe} close · higher-timeframe gaps and future bars are never silently filled</small>}
        </div>
        <span className="demo-chip">{synchronizationError ? 'SYNC BLOCKED' : synchronized ? 'SYNCHRONIZED' : 'DATA REQUIRED'}</span>
      </section>}

      {results.length > 0 && <>
        <div className="backtest-metrics catalog-summary-metrics">
          <article className="card metric-card"><span>Closed candles</span><strong>{candles.length}</strong><small>Actual downloaded/imported window</small></article>
          <article className="card metric-card"><span>Completed here</span><strong>{completed}</strong><small>{notApplicable} not applicable to {ruleTimeframeLabel(timeframe)}</small></article>
          <article className="card metric-card"><span>Blocked / data required</span><strong>{blocked}</strong><small>Reasons retained; never filled with demo trades</small></article>
          <article className="card metric-card"><span>Rules with positions</span><strong>{withTrades}</strong><small>Closed or still open in separate tests</small></article>
          <article className="card metric-card"><span>Cost assumptions</span><strong>{settings.costPips.toFixed(1)}p</strong><small>{settings.slippagePips.toFixed(1)}p slippage per fill · {settings.riskPercent}% risk</small></article>
        </div>

        <section className="card catalog-results-card">
          <div className="card-header"><div><h2>72-rule comparison</h2><p>Select a row for its own equity curve and ledger. Rows are not aggregated into portfolio performance.</p></div><span className="record-count">{filteredResults.length} / 72 shown</span></div>
          <div className="paper-filter-bar catalog-filter-bar"><label className="search-field"><Database size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search rule number, name, or category…" aria-label="Search backtest results" /></label><select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter backtest results"><option value="ALL">All 72 rows</option><option value="COMPLETED">Completed here</option><option value="BLOCKED">Blocked / not applicable</option><option value="TRADES">With closed trades</option><option value="OPEN">Open at data end</option></select></div>
          <div className="table-scroll"><table className="signals-table catalog-results-table"><thead><tr><th>Rule</th><th>Status</th><th>Closed</th><th>Open</th><th>Net P&amp;L</th><th>Return</th><th>Win rate</th><th>Profit factor</th><th>Max DD</th><th>Expectancy</th></tr></thead><tbody>{filteredResults.map((result) => {
            const status = resultStatus(result);
            const selected = selectedResult?.ruleId === result.ruleId;
            const unavailable = result.status !== 'ok';
            return <tr key={result.ruleId} className={selected ? 'selected' : ''} onClick={() => setSelectedRule(result.ruleId)} tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedRule(result.ruleId); }} title={result.reason ?? `${result.ruleName} · independent simulation`}>
              <td><strong>R{String(result.ruleId).padStart(2, '0')}</strong><small>{result.ruleName}</small></td>
              <td><span className={`rule-status ${status.className}`}>{status.label}</span></td>
              <td className="mono">{unavailable ? '—' : result.totalTrades}</td><td className="mono">{unavailable ? '—' : result.openTrades}</td>
              <td className={`mono ${!unavailable && result.netPnl < 0 ? 'loss-text' : !unavailable && result.netPnl > 0 ? 'profit-text' : ''}`}>{unavailable ? '—' : signedMoney(result.netPnl)}</td>
              <td className="mono">{unavailable ? '—' : `${result.netReturn >= 0 ? '+' : ''}${result.netReturn.toFixed(2)}%`}</td>
              <td className="mono">{unavailable || !result.totalTrades ? '—' : `${result.winRate.toFixed(1)}%`}</td>
              <td className="mono">{unavailable || !result.totalTrades ? '—' : Number.isFinite(result.profitFactor) ? result.profitFactor.toFixed(2) : '∞'}</td>
              <td className="mono">{unavailable ? '—' : `${result.maxDrawdown.toFixed(2)}%`}</td>
              <td className="mono">{unavailable || !result.totalTrades ? '—' : `${result.expectancyR >= 0 ? '+' : ''}${result.expectancyR.toFixed(2)}R`}</td>
            </tr>;
          })}</tbody></table></div>
          {!filteredResults.length && <EmptyState icon={<Database size={24} />} title="No rules match" description="Clear the search or choose another result filter." />}
        </section>

        {selectedResult && <section className="card catalog-detail-card">
          <div className="card-header"><div><span className="eyebrow">SELECTED INDEPENDENT TEST</span><h2>R{String(selectedResult.ruleId).padStart(2, '0')} · {selectedResult.ruleName}</h2><p>{getRuleDefinition(selectedResult.ruleId)?.category} · {ruleTimeframeLabel(timeframe)} · {selectedResult.source} · {selectedResult.evaluation} evaluator{selectedResult.synchronizedTimeframe ? ` · synchronized ${selectedResult.synchronizedTimeframe} (${selectedResult.synchronizedCandles} closes)` : ''}</p></div><button className="button secondary small" disabled={!selectedResult.trades.length} onClick={exportTrades}><Download size={14} />Export closed trades</button></div>
          {selectedResult.status !== 'ok' ? <EmptyState icon={<CircleAlert size={24} />} title={selectedResult.status === 'not-applicable' ? 'Not defined for this interval' : 'This rule cannot be tested with the available inputs'} description={selectedResult.reason ?? 'No result is available.'} /> : <>
            <div className="catalog-detail-metrics">
              <div><span>Ending equity</span><strong>{money(selectedResult.finalBalance)}</strong><small>Realized {money(selectedResult.realizedBalance)} + unrealized {signedMoney(selectedResult.unrealizedPnl)}</small></div>
              <div><span>Net return</span><strong className={selectedResult.netReturn >= 0 ? 'profit-text' : 'loss-text'}>{selectedResult.netReturn >= 0 ? '+' : ''}{selectedResult.netReturn.toFixed(2)}%</strong><small>{signedMoney(selectedResult.netPnl)} including open mark</small></div>
              <div><span>Closed / open</span><strong>{selectedResult.totalTrades} / {selectedResult.openTrades}</strong><small>One position maximum within this rule</small></div>
              <div><span>Win rate</span><strong>{selectedResult.totalTrades ? `${selectedResult.winRate.toFixed(1)}%` : '—'}</strong><small>Closed trades only</small></div>
              <div><span>Max drawdown</span><strong className="loss-text">−{selectedResult.maxDrawdown.toFixed(2)}%</strong><small>Close-marked equity, including open risk</small></div>
              <div><span>Expectancy</span><strong>{selectedResult.totalTrades ? `${selectedResult.expectancyR >= 0 ? '+' : ''}${selectedResult.expectancyR.toFixed(2)}R` : '—'}</strong><small>Average closed-trade R multiple</small></div>
            </div>
            {selectedResult.sessionApproximateExits > 0 && <div className="catalog-session-warning"><CircleAlert size={16} /><span>{selectedResult.sessionApproximateExits} exit(s) touched a New York session boundary and used the labeled bar-open/close approximation. Entries on boundary bars were skipped; exact intrabar cutoff sequencing is unavailable from OHLC.</span></div>}
            <div className="catalog-equity-wrap"><div className="card-header"><div><h2>Close-marked equity</h2><p>{selectedResult.barsProcessed} post-warm-up bars · {formatUtc(selectedResult.dataStartTime)} to {formatUtc(selectedResult.dataEndTime)}</p></div><span className="record-count">{selectedResult.sessionBoundaryBars} boundary bars</span></div>{selectedResult.totalTrades || selectedResult.openTrades ? <EquityChart equity={selectedResult.equity} /> : <EmptyState icon={<BarChart3 size={24} />} title="No positions in this actual data window" description="The evaluator completed, but no entry passed on an eligible closed candle. This is not a failed data request." />}</div>
            {selectedResult.openPosition && <div className="catalog-open-position"><Info size={16} /><div><strong>Position still open at the last close</strong><span>{selectedResult.openPosition.direction} from {formatPrice(selectedResult.openPosition.entry, 'EUR/USD')} · risk reference {formatPrice(selectedResult.openPosition.stopLoss, 'EUR/USD')} (no stop exit) · unrealized {signedMoney(selectedResult.unrealizedPnl)}. It is not included in closed-trade win rate or expectancy.</span></div><DirectionBadge direction={selectedResult.openPosition.direction} /></div>}
            <div className="card-header catalog-ledger-heading"><div><h2>Closed-trade ledger</h2><p>Most recent first · realized P&amp;L after configured cost and slippage</p></div><span className="record-count">{selectedResult.totalTrades} closed</span></div>
            {selectedResult.trades.length ? <div className="table-scroll"><table className="signals-table backtest-table"><thead><tr><th>Entry (UTC)</th><th>Side</th><th>Entry</th><th>Exit (UTC)</th><th>Exit / reason</th><th>Net P&amp;L</th><th>R</th><th>Balance</th></tr></thead><tbody>{[...selectedResult.trades].reverse().slice(0, 50).map((trade) => <tr key={trade.id}><td>{formatUtc(trade.entryTime)}</td><td><DirectionBadge direction={trade.direction} /></td><td className="mono">{formatPrice(trade.entry, 'EUR/USD')}</td><td>{formatUtc(trade.exitTime)}</td><td className="mono">{trade.exitPrice === null ? '—' : formatPrice(trade.exitPrice, 'EUR/USD')}<small>{trade.exitReason}</small></td><td className={`mono ${trade.pnl >= 0 ? 'profit-text' : 'loss-text'}`}>{signedMoney(trade.pnl)}</td><td className="mono">{trade.pnlR >= 0 ? '+' : ''}{trade.pnlR.toFixed(2)}R</td><td className="mono">{money(trade.balanceAfter)}</td></tr>)}</tbody></table></div> : <EmptyState icon={<RotateCcw size={24} />} title="No closed trades" description="Open marks, if any, are shown separately above. No fills have been invented to populate this ledger." />}
          </>}
        </section>}
      </>}

      {!results.length && !loading && !error && <div className="card"><EmptyState icon={<Database size={24} />} title="No historical backtest has been run" description="Load valid Biquote closed candles or choose a local CSV. Generated demo candles are intentionally not an option here." /></div>}
      <div className="backtest-footnote"><Info size={15} /> Entries use signal-close mid prices plus slippage; only later bars can trigger retained exits. Stop levels are risk-sizing references, never automatic exits; maxBars/time expiration is disabled. Targets, mean/custom-signal exits, and session cutoffs remain. Session-boundary approximations and all blocked reasons are exported with the results.</div>
    </div>
  );
}
