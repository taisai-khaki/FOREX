import { ArrowDownRight, ArrowRight, ArrowUpRight, Crosshair, ShieldCheck } from 'lucide-react';
import type { MarketAnalysis, Pair, Timeframe } from '../types';
import { formatPrice } from '../lib/format';
import { DirectionBadge, PairBadge } from './ui';

export default function SignalCard({ analysis, pair, timeframe, onDetails }: {
  analysis: MarketAnalysis;
  pair: Pair;
  timeframe: Timeframe;
  onDetails: () => void;
}) {
  const { signal, latest, bias } = analysis;
  const direction = signal?.direction ?? (bias === 'NEUTRAL' ? null : bias);
  const confidence = signal?.confidence ?? 0;
  const circumference = 2 * Math.PI * 45;

  return (
    <section className="signal-card">
      <div className="signal-card-top">
        <span className="signal-eyebrow"><Crosshair size={14} /> DETECTOR OUTPUT</span>
        <span className="analysis-live"><i /> Analysis complete</span>
      </div>
      <div className="signal-pair-row">
        <div className="signal-pair"><PairBadge pair={pair} /><div><strong>{pair}</strong><span>{timeframe} · Closed candle</span></div></div>
        {direction && <DirectionBadge direction={direction} showIcon={false} />}
      </div>

      {signal ? (
        <>
          <div className="signal-main-row">
            <div>
              <span className="signal-label">Rule-qualified setup</span>
              <div className={`signal-direction ${signal.direction.toLowerCase()}`}>
                {signal.direction === 'BUY' ? <ArrowUpRight size={34} /> : <ArrowDownRight size={34} />}
                {signal.direction}
              </div>
              <p>{signal.direction === 'BUY' ? 'Trend and momentum are aligned to the upside.' : 'Trend and momentum are aligned to the downside.'}</p>
            </div>
            <div className="confidence-ring" aria-label={`${confidence}% confidence`}>
              <svg viewBox="0 0 110 110">
                <circle cx="55" cy="55" r="45" className="confidence-track" />
                <circle cx="55" cy="55" r="45" className="confidence-value" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - confidence / 100)} />
              </svg>
              <div><strong>{confidence}%</strong><span>confidence</span></div>
            </div>
          </div>
          <div className="signal-levels-grid">
            <div><span>Entry</span><strong>{formatPrice(signal.entry, pair)}</strong></div>
            <div><span>Risk reference</span><strong className="loss-text">{formatPrice(signal.stopLoss, pair)}</strong></div>
            <div><span>Take profit</span><strong className="profit-text">{formatPrice(signal.takeProfit, pair)}</strong></div>
          </div>
          <div className="signal-risk-row">
            <span><ShieldCheck size={15} /> ATR risk sizing · no stop exit</span>
            <strong>1 : {signal.rewardRisk.toFixed(1)} <small>risk / reward</small></strong>
          </div>
        </>
      ) : (
        <div className="no-signal-state">
          <div className="no-signal-icon"><Crosshair size={28} /></div>
          <span className="signal-label">No new entry at this close</span>
          <h3>{bias === 'NEUTRAL' ? 'Market is mixed' : `${bias === 'BUY' ? 'Bullish' : 'Bearish'} bias, waiting for confirmation`}</h3>
          <p>The detector only displays a setup when every active rule passes. No trade is better than a forced trade.</p>
          <div className="no-signal-indicators">
            <span>RSI <strong>{latest.rsi.toFixed(1)}</strong></span>
            <span>MACD <strong>{latest.macdHistogram > 0 ? 'Positive' : 'Negative'}</strong></span>
          </div>
        </div>
      )}

      <div className="signal-indicator-row">
        <div><span>RSI momentum</span><strong>{latest.rsi.toFixed(1)}</strong></div>
        <div><span>MACD hist.</span><strong className={latest.macdHistogram >= 0 ? 'profit-text' : 'loss-text'}>{latest.macdHistogram > 0 ? '+' : ''}{latest.macdHistogram.toFixed(5)}</strong></div>
        <div><span>ATR</span><strong>{latest.atr.toFixed(5)}</strong></div>
      </div>
      <button className="signal-details-button" onClick={onDetails} disabled={!signal}>
        {signal ? 'View full analysis' : 'No setup to inspect'} <ArrowRight size={16} />
      </button>
    </section>
  );
}
