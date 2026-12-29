import { useMemo, useState } from 'react';
import { ArrowRight, Pause, Play, Radio, Search, SlidersHorizontal } from 'lucide-react';
import type {
  DataKind,
  Signal,
  SignalCenterDataKind,
  SignalCenterTimeframeView,
  StrategyConfig,
  Timeframe,
  Trade,
  View,
} from '../types';
import { TIMEFRAMES } from '../types';
import { formatPrice } from '../lib/format';
import SignalsTable from './SignalsTable';
import { DirectionBadge, EmptyState, PairBadge } from './ui';

const timeframeLabels: Record<Timeframe, string> = {
  '1m': 'M1', '5m': 'M5', '15m': 'M15', '30m': 'M30',
  '1h': 'H1', '2h': 'H2', '4h': 'H4', '1d': 'D1',
};

const coverageLabels: Record<SignalCenterTimeframeView['coverage'], string> = {
  connecting: 'Connecting',
  warming: 'Warming up',
  'no-setup': 'No qualifying setup',
  ready: 'Setup detected',
  stale: 'Stale history',
  unavailable: 'Unavailable',
  blocked: 'Blocked',
};

function sourceName(kind: DataKind | null | undefined): string {
  return kind === 'biquote' ? 'Biquote' : kind === 'csv' ? 'Imported CSV' : kind === 'demo' ? 'Simulated demo' : 'No source';
}

function aggregateSourceName(kind: SignalCenterDataKind): string {
  return kind === 'mixed' ? 'Mixed labeled sources' : kind === 'unavailable' ? 'No usable source' : sourceName(kind);
}

function aggregateBadge(kind: SignalCenterDataKind): string {
  return kind === 'biquote' ? 'BIQUOTE · PER INTERVAL' : kind === 'csv' ? 'LOCAL CSV · PER INTERVAL' : kind === 'demo' ? 'EXPLICIT SIMULATED DATA' : kind === 'mixed' ? 'MIXED · SEE EACH ROW' : 'NO USABLE HISTORY';
}

export default function SignalsView({ trades, liveSignals, autoScan, strategy, dataKind, frames, onToggleScan, onSelectTrade, onSelectSignal, onNavigate }: {
  trades: Trade[];
  liveSignals: Signal[];
  autoScan: boolean;
  strategy: StrategyConfig;
  dataKind: SignalCenterDataKind;
  frames: SignalCenterTimeframeView[];
  onToggleScan: () => void;
  onSelectTrade: (trade: Trade) => void;
  onSelectSignal: (signal: Signal) => void;
  onNavigate: (view: View) => void;
}) {
  const [query, setQuery] = useState('');
  const [direction, setDirection] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [timeframeFilter, setTimeframeFilter] = useState<'ALL' | Timeframe>('ALL');
  const frameByTimeframe = useMemo(() => new Map(frames.map((frame) => [frame.timeframe, frame])), [frames]);
  const filtered = useMemo(() => trades.filter((trade) => {
    const matchesQuery = trade.signal.pair.toLowerCase().includes(query.toLowerCase());
    const matchesDirection = direction === 'ALL' || trade.signal.direction === direction;
    const matchesStatus = status === 'ALL' || (status === 'ACTIVE' ? trade.status === 'active' : trade.status !== 'active');
    const matchesTimeframe = timeframeFilter === 'ALL' || trade.signal.timeframe === timeframeFilter;
    return matchesQuery && matchesDirection && matchesStatus && matchesTimeframe;
  }), [trades, query, direction, status, timeframeFilter]);

  const scanLabel = dataKind === 'csv'
    ? 'Static imported CSV history · select an interval in Data sources'
    : !autoScan
      ? 'Automated scanning paused · retained history remains labeled'
      : dataKind === 'biquote'
        ? 'Seven public histories · concurrent 30-second refresh'
        : dataKind === 'demo'
          ? 'Explicit demo scan · supported intervals only'
          : dataKind === 'mixed'
            ? 'Multi-source scan · provenance stays on each interval'
            : 'Waiting for usable timeframe history';
  const evaluableCount = frames.filter((frame) => frame.coverage === 'ready' || frame.coverage === 'no-setup').length;
  const historyDescription = dataKind === 'demo'
    ? 'Simulated forward outcomes · generated demo candles are not historical evidence'
    : dataKind === 'mixed'
      ? 'Each row keeps its own source and readiness · simulated exits; costs excluded'
      : dataKind === 'csv'
        ? 'Imported-history detector outcomes · simulated exits; costs excluded'
        : dataKind === 'biquote'
          ? 'Biquote-history detector outcomes · simulated exits; costs excluded'
          : 'No detector outcomes until validated history is available';
  const hasFilters = Boolean(query) || direction !== 'ALL' || status !== 'ALL' || timeframeFilter !== 'ALL';

  return (
    <div className="view signals-view">
      <div className="page-heading"><div><span className="eyebrow">MULTI-TIMEFRAME AUTOMATED MONITOR</span><h1>Signal center</h1><p>Independent closed-candle detection across M1, M5, M15, M30, H1, H4 and D1, with explicit H2 and source coverage.</p></div><div className="page-actions"><button className="button secondary" onClick={() => onNavigate('strategy')}><SlidersHorizontal size={16} />Edit strategy</button><button className={`button ${autoScan ? 'secondary' : 'primary'}`} onClick={onToggleScan}>{autoScan ? <Pause size={16} /> : <Play size={16} />}{autoScan ? 'Pause scanner' : 'Resume scanner'}</button></div></div>

      <div className="signal-summary-strip">
        <div><span className="summary-icon green"><Radio size={19} /></span><p>Latest setups<strong>{liveSignals.length}</strong></p></div>
        <div><p>Buy setups<strong className="profit-text">{liveSignals.filter((signal) => signal.direction === 'BUY').length}</strong></p></div>
        <div><p>Sell setups<strong className="loss-text">{liveSignals.filter((signal) => signal.direction === 'SELL').length}</strong></p></div>
        <div><p>Average confidence<strong>{liveSignals.length ? Math.round(liveSignals.reduce((sum, signal) => sum + signal.confidence, 0) / liveSignals.length) : 0}%</strong></p></div>
        <div className="scan-status"><i className={autoScan && dataKind === 'biquote' ? 'online' : ''} /><span>{scanLabel}<small>{strategy.name} · {aggregateSourceName(dataKind)}</small></span></div>
      </div>

      <section className="card signal-coverage-card" aria-labelledby="signal-coverage-title">
        <div className="card-header signal-coverage-header"><div><h2 id="signal-coverage-title">Timeframe coverage</h2><p>Readiness is reported separately from detection. No setup is not the same as missing history.</p></div><span className="record-count">{evaluableCount}/{frames.length} evaluable</span></div>
        <div className="signal-coverage-grid">
          {frames.map((frame) => (
            <article className={`signal-coverage-frame ${frame.coverage}`} key={frame.timeframe} data-timeframe={frame.timeframe}>
              <div className="signal-coverage-top"><strong>{timeframeLabels[frame.timeframe]} <span>{frame.timeframe}</span></strong><span className={`coverage-status ${frame.coverage}`}>{coverageLabels[frame.coverage]}</span></div>
              <p>{frame.message}</p>
              <small>{sourceName(frame.dataKind)} · {frame.availableBars} bars · minimum {frame.requiredBars}</small>
            </article>
          ))}
        </div>
        <div className="signal-coverage-note">Connecting and warming intervals are not ready. Stale bars never become current setups; retained historical rows remain labeled. H2 requires a validated H2 CSV. Generated candles appear only after explicit demo selection, never as a public-history substitute.</div>
      </section>

      {liveSignals.length > 0 && <section className="live-setup-section"><div className="section-title-row"><div><h2>Latest closed-candle setups</h2><p>Every qualifying interval is shown; select a card to inspect its own source.</p></div><span className="demo-chip">{aggregateBadge(dataKind)}</span></div><div className="live-setup-grid">{liveSignals.map((signal) => {
        const frame = frameByTimeframe.get(signal.timeframe);
        return <button className="live-setup-card" key={signal.id} onClick={() => onSelectSignal(signal)}><div><span className="table-market"><PairBadge pair={signal.pair} small /><strong>{signal.pair}</strong></span><DirectionBadge direction={signal.direction} /></div><div className="live-setup-meta"><span>{timeframeLabels[signal.timeframe]} · {signal.timeframe}</span><span>{sourceName(frame?.dataKind)}</span></div><div className="live-setup-price"><span>Entry<strong>{formatPrice(signal.entry, signal.pair)}</strong></span><span>Confidence<strong>{signal.confidence}%</strong></span><span>Target<strong>1 : {signal.rewardRisk.toFixed(1)}</strong></span></div><span className="live-setup-link">Inspect setup <ArrowRight size={14} /></span></button>;
      })}</div></section>}

      <section className="card signal-history-card">
        <div className="card-header signal-history-header"><div><h2>Detector history</h2><p>{historyDescription}</p></div><span className="record-count">{filtered.length} events</span></div>
        <div className="filter-bar"><label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter by market…" aria-label="Filter signals by market" /></label><div className="segmented-control"><button className={direction === 'ALL' ? 'active' : ''} onClick={() => setDirection('ALL')}>All sides</button><button className={direction === 'BUY' ? 'active' : ''} onClick={() => setDirection('BUY')}>Buy</button><button className={direction === 'SELL' ? 'active' : ''} onClick={() => setDirection('SELL')}>Sell</button></div><select className="filter-select timeframe-filter" value={timeframeFilter} onChange={(event) => setTimeframeFilter(event.target.value as 'ALL' | Timeframe)} aria-label="Filter by timeframe"><option value="ALL">All timeframes</option>{TIMEFRAMES.map((item) => <option key={item} value={item}>{timeframeLabels[item]} · {item}</option>)}</select><select className="filter-select status-filter" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status"><option value="ALL">All statuses</option><option value="ACTIVE">Monitoring</option><option value="CLOSED">Closed</option></select></div>
        {filtered.length ? <SignalsTable trades={filtered} frames={frames} onSelect={onSelectTrade} /> : <EmptyState icon={<Search size={24} />} title={hasFilters ? 'No matching signals' : 'No qualifying detector events'} description={hasFilters ? 'Clear one or more filters to see additional detector events.' : 'No detector events are available yet. Check Timeframe coverage: connecting, warming, stale, unavailable, and blocked intervals are not ready setups.'} />}
      </section>
    </div>
  );
}
