import { useRef, useState } from 'react';
import {
  Check,
  Database,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Info,
  Radio,
  RefreshCw,
  Upload,
  ShieldCheck,
} from 'lucide-react';
import { TIMEFRAMES, type Candle, type FeedState, type Timeframe } from '../types';
import { parseCandleCsv } from '../lib/market';
import { formatPrice, formatQuoteAge } from '../lib/format';
import { Toggle } from './ui';
import MetaTraderDownload from './MetaTraderDownload';

const TIMEFRAME_LABELS: Record<Timeframe, string> = {
  '1m': 'M1', '5m': 'M5', '15m': 'M15', '30m': 'M30',
  '1h': 'H1', '2h': 'H2', '4h': 'H4', '1d': 'D1',
};

export default function DataSourcesView({
  sourceLabel,
  timeframe,
  onTimeframeChange,
  fileName,
  autoScan,
  feed,
  feedEnabled,
  feedActive,
  dataKind,
  isInitialPublicLoad,
  onToggleScan,
  onImport,
  onTemplate,
  onDocs,
  onNotify,
  onFeedEnabledChange,
  onRefreshFeed,
}: {
  sourceLabel: string;
  timeframe: Timeframe;
  onTimeframeChange: (timeframe: Timeframe) => void;
  fileName: string;
  autoScan: boolean;
  feed: FeedState;
  feedEnabled: boolean;
  feedActive: boolean;
  dataKind: 'biquote' | 'csv' | 'demo';
  isInitialPublicLoad: boolean;
  onToggleScan: () => void;
  onImport: (candles: Candle[], fileName: string) => void;
  onTemplate: () => void;
  onDocs: () => void;
  onNotify: (message: string) => void;
  onFeedEnabledChange: (enabled: boolean) => void;
  onRefreshFeed: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setImporting(true);
    try {
      const candles = parseCandleCsv(await file.text());
      onImport(candles, file.name);
      onNotify(`${file.name} imported. Detector recalculated on ${candles.length} EUR/USD candles.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The CSV could not be imported.');
    } finally {
      setImporting(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const publicBadge = !feedEnabled || fileName
    ? 'STANDBY'
    : feed.status === 'live'
      ? 'FRESH · INDICATIVE'
      : feed.status === 'closed'
        ? 'MARKET CLOSED'
        : feed.status === 'stale'
          ? 'STALE DATA'
          : feed.status === 'fallback'
            ? 'DEMO FALLBACK'
            : feed.status === 'refreshing' ? 'REFRESHING' : 'CONNECTING';
  const refreshing = feed.status === 'connecting' || feed.status === 'refreshing';

  return (
    <div className="view data-view">
      <div className="page-heading">
        <div><span className="eyebrow">MARKET DATA</span><h1>Data sources</h1><p>EUR/USD only—with the source and freshness visible at every step.</p></div>
      </div>
      <MetaTraderDownload />
      <div className="data-privacy-banner">
        <ShieldCheck size={19} />
        <div><strong>CSV files stay in your browser.</strong><span>Public feed requests go directly from your browser to Biquote; that provider can see your IP address and the requested EUR/USD symbol. No credentials are stored.</span></div>
      </div>
      {error && <div className="form-error" role="alert"><Info size={16} />{error}</div>}

      <div className="data-source-grid">
        <section className={`card data-source-card ${feedEnabled && !fileName ? 'selected' : ''}`}>
          <div className="data-card-top">
            <span className="data-source-icon provider"><Radio size={23} /></span>
            <span className={feed.status === 'live' && feedEnabled ? 'connected-badge' : feed.status === 'stale' || feed.status === 'fallback' ? 'fallback-badge' : 'neutral-badge'}>{publicBadge}</span>
          </div>
          <h2>Biquote · EUR/USD</h2>
          <p>Public no-key, browser-direct candles and ticks. Indicative MT5/CFD mid prices—not executable or exchange-official quotes.</p>
          <div className="data-card-meta">
            <span>Coverage<strong>EUR/USD only</strong></span>
            <span>Refresh<strong>{autoScan && feedActive ? 'Quote 1s · candles 30s' : 'Manual'}</strong></span>
            <span>Data type<strong className="warning-text">Indicative</strong></span>
          </div>
          {feed.quote && feedEnabled && (
            <div className="provider-quote-details">
              <span>Mid<strong>{formatPrice(feed.quote.mid, 'EUR/USD')}</strong></span>
              <span>Bid / ask<strong>{formatPrice(feed.quote.bid, 'EUR/USD')} / {formatPrice(feed.quote.ask, 'EUR/USD')}</strong></span>
              <span>Age at check<strong>{formatQuoteAge(feed.quote.quoteAgeSeconds)}</strong></span>
              <span>Upstream<strong>{feed.source ?? feed.quote.source}</strong></span>
            </div>
          )}
          <div className={`feed-status-message ${feed.status}`}><Info size={15} /><p>{fileName ? 'Public requests are suspended while this CSV is active.' : feedEnabled ? feed.message : 'Public feed is disabled. Enable it to request fresh EUR/USD data.'}</p></div>
          {feedEnabled && !fileName ? (
            <>
              <button className="button secondary full-width" disabled={!feedActive || refreshing} onClick={onRefreshFeed}>
                <RefreshCw size={15} className={refreshing ? 'spin' : ''} />{refreshing ? 'Contacting Biquote…' : 'Refresh public feed'}
              </button>
              <button className="text-button template-button" onClick={() => onFeedEnabledChange(false)}>Switch to demo feed</button>
            </>
          ) : (
            <button className="button primary full-width" onClick={() => onFeedEnabledChange(true)}>Enable Biquote EUR/USD</button>
          )}
          <button className="text-button template-button" onClick={onDocs}>Validation & fallback details</button>
        </section>

        <section className={`card data-source-card ${fileName ? 'selected' : ''}`}>
          <div className="data-card-top">
            <span className="data-source-icon csv"><FileSpreadsheet size={23} /></span>
            {fileName ? <span className="connected-badge"><i />ACTIVE</span> : <span className="neutral-badge">LOCAL</span>}
          </div>
          <h2>CSV candle import</h2>
          <p>Use your own EUR/USD historical OHLC data. Importing suspends public requests and keeps the file local.</p>
          <div className="config-field csv-interval-field"><label htmlFor="csv-candle-interval">CSV candle interval</label><select id="csv-candle-interval" aria-label="CSV candle interval" value={timeframe} onChange={(event) => onTimeframeChange(event.target.value as Timeframe)}>{TIMEFRAMES.map((item) => <option key={item} value={item}>{TIMEFRAME_LABELS[item]}</option>)}</select></div>
          <p className="csv-pair-hint">For Rules 29–30, import both intervals (H1 + M5 or H4 + M15). Either order works; both validated files are retained as a pair.</p>
          <input ref={inputRef} type="file" accept=".csv,text/csv" hidden onChange={(event) => readFile(event.target.files?.[0])} />
          <button className="button secondary full-width" disabled={importing} onClick={() => inputRef.current?.click()}><Upload size={16} />{importing ? 'Validating…' : 'Choose CSV file'}</button>
          <button className="text-button template-button" onClick={onTemplate}><Download size={14} />Download EUR/USD template</button>
          {fileName && <div className="imported-file"><Check size={14} /><span>{fileName}</span></div>}
          <div className="data-card-footer"><span>History: <strong>Static until replaced</strong></span><FileSpreadsheet size={17} /></div>
        </section>

        <section className={`card data-source-card ${dataKind === 'demo' && !isInitialPublicLoad ? 'selected' : ''}`}>
          <div className="data-card-top">
            <span className="data-source-icon demo"><FlaskConical size={23} /></span>
            <span className={isInitialPublicLoad ? 'neutral-badge' : dataKind === 'demo' && feedEnabled ? 'fallback-badge' : dataKind === 'demo' ? 'connected-badge' : 'neutral-badge'}>
              {isInitialPublicLoad ? 'STANDBY' : dataKind === 'demo' && feedEnabled ? 'AUTO FALLBACK' : dataKind === 'demo' ? 'ACTIVE' : 'AVAILABLE'}
            </span>
          </div>
          <h2>Simulated fallback</h2>
          <p>Deterministic EUR/USD candles used only after an initial public-feed failure or when you explicitly select demo mode.</p>
          <div className="data-card-meta">
            <span>Coverage<strong>EUR/USD only</strong></span>
            <span>Update<strong>12 seconds</strong></span>
            <span>Data type<strong className="warning-text">Simulated</strong></span>
          </div>
          <div className={`feed-status-message ${isInitialPublicLoad ? 'connecting' : 'fallback'}`}><FlaskConical size={15} /><p>{isInitialPublicLoad ? 'Waiting for the first valid public response. No simulated candles are being used.' : 'Never represented as live market data. Automatic retry continues only while the public feed is enabled and the scanner is running.'}</p></div>
          {isInitialPublicLoad || dataKind !== 'demo' ? (
            <button className="button secondary full-width" onClick={() => onFeedEnabledChange(false)}>Use demo instead</button>
          ) : feedEnabled ? (
            <button className="button secondary full-width" onClick={() => onFeedEnabledChange(false)}>Disable public auto-retry</button>
          ) : (
            <div className="demo-active-label"><Check size={15} />Demo mode active · no public requests</div>
          )}
          <div className="data-card-footer"><span>Currently: <strong>{sourceLabel}</strong></span><FlaskConical size={17} /></div>
        </section>
      </div>

      <div className="data-bottom-grid">
        <section className="card data-format-card">
          <div className="card-header"><div><h2>CSV format</h2><p>One EUR/USD row per closed candle, oldest to newest</p></div><Database size={19} /></div>
          <div className="format-code">time,open,high,low,close,volume<br />2026-12-24T08:00:00Z,1.08410,1.08455,1.08390,1.08442,1240</div>
          <div className="format-rules">
            <span><Check size={14} />Required: time, open, high, low, close</span>
            <span><Check size={14} />Optional: volume or tick volume</span>
            <span><Check size={14} />Minimum: 60 valid candles</span>
            <span><Check size={14} />Time: ISO date, Unix seconds, or milliseconds</span>
          </div>
        </section>
        <section className="card scanner-settings-card">
          <div className="card-header">
            <div><h2>Automated scanner</h2><p>{isInitialPublicLoad ? 'Waiting for the initial public response' : dataKind === 'biquote' ? 'Public quote every second; closed candles every 30 seconds' : dataKind === 'csv' ? 'Imported history is static' : 'Advance the simulated fallback series'}</p></div>
            <Toggle checked={autoScan} onChange={onToggleScan} label="Toggle automated scanner" />
          </div>
          <div className="scanner-setting-row">
            <span>Interval<strong>{isInitialPublicLoad ? 'Connecting' : dataKind === 'biquote' ? 'Quote 1s · candles 30s' : dataKind === 'csv' ? 'Static file' : '12 seconds'}</strong></span>
            <span>Confirmation<strong>Closed candle</strong></span>
            <span>Market<strong>EUR/USD</strong></span>
          </div>
          <div className="scanner-demo-note">
            {isInitialPublicLoad || dataKind === 'biquote' ? <Radio size={16} /> : <FlaskConical size={16} />}
            <p>{isInitialPublicLoad
              ? 'No simulated candles or detector events are shown while the initial public request is pending.'
              : !autoScan
                ? 'Scanner is paused. Manual public refresh remains available from the Biquote card.'
                : dataKind === 'biquote'
                ? 'Refreshing the indicative public quote every 1 second and closed-candle history every 30 seconds. Signals use closed candles; no orders are placed.'
                : dataKind === 'csv'
                  ? 'CSV history does not advance automatically. Import another file to recalculate the detector.'
                  : 'Scanner is running on simulated data. No live-market alerts or orders are being sent.'}</p>
          </div>
        </section>
      </div>
    </div>
  );
}
