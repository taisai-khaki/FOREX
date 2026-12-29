import { Activity, ArrowRight, BarChart3, Check, ChevronRight, Crosshair, Pause, Play, Settings2, ShieldCheck, Target, TrendingUp } from 'lucide-react';
import type { FeedState, MarketAnalysis, MarketQuote, Pair, Signal, StrategyConfig, Timeframe, Trade, View } from '../types';
import { PAIRS, TIMEFRAMES } from '../types';
import { formatPrice, formatQuoteAge } from '../lib/format';
import { getPairChange } from '../lib/market';
import { getEvaluatorCount } from '../lib/ruleCatalog';
import CandleChart from './CandleChart';
import SignalCard from './SignalCard';
import SignalsTable from './SignalsTable';
import { PairBadge, Toggle } from './ui';

const pairNames: Record<Pair, string> = {
  'EUR/USD': 'Euro / US Dollar',
};

interface OverviewProps {
  pair: Pair;
  timeframe: Timeframe;
  candles: Parameters<typeof CandleChart>[0]['candles'];
  analysis: MarketAnalysis;
  strategy: StrategyConfig;
  recentTrades: Trade[];
  liveSignals: Signal[];
  autoScan: boolean;
  sourceLabel: string;
  dataKind: 'biquote' | 'csv' | 'demo';
  feed: FeedState;
  quote: MarketQuote | null;
  onPairChange: (pair: Pair) => void;
  onTimeframeChange: (timeframe: Timeframe) => void;
  onToggleScan: () => void;
  onNavigate: (view: View) => void;
  onSelectTrade: (trade: Trade) => void;
  onSelectSignal: (signal: Signal) => void;
  onExpandChart: () => void;
}

export default function Overview(props: OverviewProps) {
  const { pair, timeframe, candles, analysis, strategy, recentTrades, liveSignals, autoScan, sourceLabel, dataKind, feed, quote } = props;
  const last = candles[candles.length - 1];
  const showDayChange = Boolean(dataKind === 'biquote' && quote && feed.status === 'live');
  const change = dataKind === 'biquote' && quote && feed.status === 'live' ? quote.dayDiffPercent : getPairChange(candles);
  const displayedPrice = dataKind === 'biquote' && quote ? quote.mid : last.close;

  return (
    <div className="view overview-view">
      <div className="page-heading">
        <div><span className="eyebrow">MARKET INTELLIGENCE</span><h1>Signal overview</h1><p>Monitor momentum, define your risk, and let the rules do the watching.</p></div>
        <div className="page-actions">
          <button className="button secondary" onClick={props.onToggleScan}>{autoScan ? <Pause size={16} /> : <Play size={16} />}{autoScan ? 'Pause scanner' : 'Resume scanner'}</button>
          <button className="button primary" onClick={() => props.onNavigate('backtest')}><BarChart3 size={16} />Run backtest</button>
        </div>
      </div>

      <div className="stats-grid">
        <article className="stat-card"><div className="stat-top"><span className="stat-icon green"><Activity size={19} /></span><span className="stat-note">{autoScan ? 'Scanner active' : 'Scanner paused'}</span></div><div className="stat-value">{String(liveSignals.length).padStart(2, '0')}<small> / {PAIRS.length}</small></div><h3>Active setup</h3><p>EUR/USD watchlist</p></article>
        <article className="stat-card"><div className="stat-top"><span className="stat-icon blue"><Target size={19} /></span><span className="stat-note">PDF research catalogue</span></div><div className="stat-value">72<small> rules</small></div><h3>Catalogued setups</h3><p>Definitions retained, including blocked rows</p></article>
        <article className="stat-card"><div className="stat-top"><span className="stat-icon amber"><TrendingUp size={19} /></span><span className="stat-note">Implementation status</span></div><div className="stat-value">{getEvaluatorCount()}<small> drafts</small></div><h3>Numeric + approximate evaluators</h3><p>Not verified PDF-identical or profitable</p></article>
        <article className="stat-card"><div className="stat-top"><span className="stat-icon violet"><ShieldCheck size={19} /></span><span className="stat-note">Sizing reference</span></div><div className="stat-value">{strategy.riskPercent.toFixed(1)}<small>%</small></div><h3>Risk per trade</h3><p>ATR-based distance · no stop exit</p></article>
      </div>

      <div className="dashboard-grid">
        <section className="card chart-card">
          <div className="chart-card-header">
            <div className="market-identity">
              <PairBadge pair={pair} />
              <div>
                <div className="market-select-row">
                  {PAIRS.length > 1 ? (
                    <select aria-label="Selected market" value={pair} onChange={(event) => props.onPairChange(event.target.value as Pair)}>{PAIRS.map((item) => <option key={item}>{item}</option>)}</select>
                  ) : <strong className="single-pair-label">{pair}</strong>}
                  <span className={`demo-chip ${dataKind === 'biquote' ? 'public' : ''}`}>{dataKind === 'csv' ? 'CSV' : dataKind === 'biquote' ? `BIQUOTE · ${feed.status.toUpperCase()}` : 'DEMO'}</span>
                </div>
                <span>{pairNames[pair]} · {sourceLabel}</span>
              </div>
            </div>
            <div className="market-price">
              <strong>{formatPrice(displayedPrice, pair)}</strong>
              {dataKind === 'biquote' && quote ? (
                showDayChange
                  ? <span className={change >= 0 ? 'profit-text' : 'loss-text'}>{change >= 0 ? '+' : ''}{change.toFixed(2)}% <small>day</small></span>
                  : <span className="market-price-note">Day change unavailable · {feed.status}</span>
              ) : <span className={change >= 0 ? 'profit-text' : 'loss-text'}>{change >= 0 ? '+' : ''}{change.toFixed(2)}% <small>24 bars</small></span>}
            </div>
          </div>
          <div className="chart-subheader">
            <div className="segmented-control timeframe-control">{TIMEFRAMES.map((item) => <button key={item} className={timeframe === item ? 'active' : ''} onClick={() => props.onTimeframeChange(item)}>{item}</button>)}</div>
            <span className="closed-candle-label"><i />{dataKind === 'biquote' ? autoScan ? '1s quote · 30s closed candles' : 'Quote refresh paused · closed candles' : 'Closed-candle analysis'}</span>
          </div>
          {dataKind === 'biquote' && quote && (
            <div className={`quote-strip ${feed.status}`} title={feed.message}>
              <span>Bid<strong>{formatPrice(quote.bid, pair)}</strong></span>
              <span>Ask<strong>{formatPrice(quote.ask, pair)}</strong></span>
              <span>Spread<strong>{formatPrice(quote.spread, pair)}</strong></span>
              <span>Age at check<strong>{formatQuoteAge(quote.quoteAgeSeconds)}</strong></span>
              <span>Market<strong>{quote.marketState}</strong></span>
            </div>
          )}
          <CandleChart candles={candles} pair={pair} fastPeriod={strategy.fastEma} slowPeriod={strategy.slowEma} signal={analysis.signal} onExpand={props.onExpandChart} />
          <div className="chart-footer">
            <span>{dataKind === 'csv' ? 'Imported candles · validated and processed locally.' : dataKind === 'biquote' ? feed.message : feed.message || 'Prices are simulated for product demonstration.'}</span>
            <button onClick={() => props.onNavigate('data')}>Data source <ChevronRight size={14} /></button>
          </div>
        </section>
        <SignalCard analysis={analysis} pair={pair} timeframe={timeframe} onDetails={() => { if (analysis.signal) props.onSelectSignal(analysis.signal); }} />
      </div>

      <div className="bottom-grid">
        <section className="card recent-card">
          <div className="card-header"><div><h2>Recent detector events</h2><p>{dataKind === 'biquote' ? 'Biquote-history detector outcomes · simulated exits; costs excluded' : dataKind === 'csv' ? 'Imported-history detector outcomes · simulated exits; costs excluded' : 'Simulated forward outcomes · not historical evidence'}</p></div><button className="text-button" onClick={() => props.onNavigate('signals')}>View all <ArrowRight size={15} /></button></div>
          <SignalsTable trades={recentTrades.slice(0, 6)} onSelect={props.onSelectTrade} compact />
        </section>
        <aside className="card strategy-summary">
          <div className="card-header"><div><span className="eyebrow">ACTIVE PLAYBOOK</span><h2>{strategy.name}</h2></div><Toggle checked={autoScan} onChange={props.onToggleScan} label="Toggle automated scanner" /></div>
          <div className="strategy-rule-list">
            <div><span className="rule-icon"><TrendingUp size={16} /></span><div><strong>Trend alignment</strong><span>EMA {strategy.fastEma} vs EMA {strategy.slowEma}</span></div><Check size={15} /></div>
            <div><span className="rule-icon"><Activity size={16} /></span><div><strong>Momentum filter</strong><span>RSI {strategy.rsiBuy} / {strategy.rsiSell} + MACD</span></div><Check size={15} /></div>
            <div><span className="rule-icon"><Crosshair size={16} /></span><div><strong>Risk reference + target</strong><span>{strategy.stopAtr} × ATR sizing only · {strategy.rewardRisk}R target · no stop exit</span></div><Check size={15} /></div>
          </div>
          <div className="strategy-summary-footer"><span><i className={autoScan ? 'online' : ''} />{autoScan ? 'Watching EUR/USD' : 'Automated watch paused'}</span><button className="button secondary small" onClick={() => props.onNavigate('strategy')}><Settings2 size={15} />Edit rules</button></div>
        </aside>
      </div>
    </div>
  );
}
