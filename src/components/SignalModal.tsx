import { Check, ShieldAlert } from 'lucide-react';
import type { Pair, Signal, Trade } from '../types';
import { formatPrice, formatTime } from '../lib/format';
import { DirectionBadge, Modal, PairBadge, StatusPill } from './ui';

export default function SignalModal({ signal, trade, dataKind, onClose }: {
  signal: Signal;
  trade?: Trade;
  dataKind: 'biquote' | 'csv' | 'demo';
  onClose: () => void;
}) {
  const pair: Pair = signal.pair;
  const sourceLabel = dataKind === 'biquote' ? 'BIQUOTE HISTORY' : dataKind === 'csv' ? 'IMPORTED CSV HISTORY' : 'SIMULATED DEMO DATA';
  const outcomeLabel = dataKind === 'biquote' ? 'Biquote-history detector outcome · simulated exit' : dataKind === 'csv' ? 'Imported-history detector outcome · simulated exit' : 'Simulated forward outcome';
  return (
    <Modal title={`${signal.pair} ${signal.direction} setup`} eyebrow={`SIGNAL INSPECTOR · ${sourceLabel}`} onClose={onClose} wide>
      <div className="signal-modal-summary">
        <div className="signal-pair"><PairBadge pair={pair} /><div><strong>{signal.pair} · {signal.timeframe}</strong><span>{formatTime(signal.timestamp)}</span></div></div>
        <div className="signal-modal-badges"><DirectionBadge direction={signal.direction} />{trade && <StatusPill status={trade.status} />}</div>
      </div>
      <div className="modal-metrics-grid">
        <div><span>Confidence</span><strong>{signal.confidence}%</strong></div>
        <div><span>Entry</span><strong>{formatPrice(signal.entry, pair)}</strong></div>
        <div><span>Risk reference · no stop exit</span><strong className="loss-text">{formatPrice(signal.stopLoss, pair)}</strong></div>
        <div><span>Take profit</span><strong className="profit-text">{formatPrice(signal.takeProfit, pair)}</strong></div>
      </div>
      <div className="modal-section">
        <h3>Why the detector fired</h3>
        <ul className="reason-list">{signal.reasons.map((reason) => <li key={reason}><span><Check size={14} /></span>{reason}</li>)}</ul>
      </div>
      <div className="modal-section">
        <h3>Indicator snapshot</h3>
        <div className="indicator-table">
          <div><span>Fast EMA</span><strong>{signal.indicators.emaFast.toFixed(5)}</strong></div>
          <div><span>Slow EMA</span><strong>{signal.indicators.emaSlow.toFixed(5)}</strong></div>
          <div><span>RSI</span><strong>{signal.indicators.rsi.toFixed(2)}</strong></div>
          <div><span>MACD histogram</span><strong>{signal.indicators.macdHistogram.toFixed(6)}</strong></div>
          <div><span>ATR</span><strong>{signal.indicators.atr.toFixed(6)}</strong></div>
          <div><span>Reward / risk</span><strong>1 : {signal.rewardRisk.toFixed(1)}</strong></div>
        </div>
      </div>
      {trade && trade.status !== 'active' && (
        <div className="modal-section trade-outcome">
          <h3>{outcomeLabel}</h3>
          <div><span>Exit price<strong>{formatPrice(trade.exitPrice, pair)}</strong></span><span>R multiple<strong className={trade.pnlR >= 0 ? 'profit-text' : 'loss-text'}>{trade.pnlR >= 0 ? '+' : ''}{trade.pnlR.toFixed(2)}R</strong></span></div>
        </div>
      )}
      <div className="risk-note"><ShieldAlert size={18} /><p>Signal confidence is a rule-strength score, not a probability of profit. Outcomes from this original detector exclude spread, fees, and slippage. {dataKind === 'demo' ? 'Generated demo candles are not historical evidence.' : 'Validate the actual source window with out-of-sample data.'} Never risk capital you cannot afford to lose.</p></div>
    </Modal>
  );
}
