import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Activity, Check, Crosshair, Info, RotateCcw, Save, ShieldCheck, SlidersHorizontal, TrendingUp } from 'lucide-react';
import type { Candle, MarketAnalysis, Pair, StrategyConfig, Timeframe } from '../types';
import { analyzeMarket, DEFAULT_STRATEGY, validateStrategy } from '../lib/signals';
import { formatPrice } from '../lib/format';
import { DirectionBadge, PairBadge } from './ui';

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="strategy-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}

function NumberField({ label, value, onChange, min, max, step = 1, hint }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  hint?: string;
}) {
  return <Field label={label} hint={hint}><input type="number" value={value} min={min} max={max} step={step} onChange={(event) => onChange(Number(event.target.value))} /></Field>;
}

export default function StrategyView({ strategy, onSave, pair, timeframe, candles, sourceLabel, onNotify }: {
  strategy: StrategyConfig;
  onSave: (strategy: StrategyConfig) => void;
  pair: Pair;
  timeframe: Timeframe;
  candles: Candle[];
  sourceLabel: string;
  onNotify: (message: string) => void;
}) {
  const [draft, setDraft] = useState(strategy);
  const [error, setError] = useState('');
  useEffect(() => setDraft(strategy), [strategy]);
  const update = <K extends keyof StrategyConfig>(key: K, value: StrategyConfig[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const analysis: MarketAnalysis = useMemo(() => analyzeMarket(candles, draft, pair, timeframe), [candles, draft, pair, timeframe]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(strategy);

  const save = () => {
    const validationError = validateStrategy(draft);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    onSave({ ...draft, name: draft.name.trim() || 'Untitled strategy' });
    onNotify('Strategy saved. The scanner and original detector history now use these rules; catalogue backtests keep their own 72 rule definitions.');
  };

  return (
    <div className="view strategy-view">
      <div className="page-heading"><div><span className="eyebrow">RULE BUILDER</span><h1>Strategy studio</h1><p>Turn your market thesis into explicit, testable detection rules.</p></div><div className="page-actions"><button className="button secondary" onClick={() => { setDraft(DEFAULT_STRATEGY); setError(''); }}><RotateCcw size={16} />Reset defaults</button><button className="button primary" disabled={!dirty} onClick={save}><Save size={16} />Save strategy</button></div></div>
      {error && <div className="form-error" role="alert"><Info size={16} />{error}</div>}
      <div className="strategy-layout">
        <div className="strategy-form-stack">
          <section className="card form-section">
            <div className="form-section-heading"><span><SlidersHorizontal size={18} /></span><div><h2>Strategy basics</h2><p>Name your playbook and choose which sides to detect.</p></div></div>
            <div className="form-grid">
              <Field label="Strategy name"><input className="wide-input" value={draft.name} maxLength={40} onChange={(event) => update('name', event.target.value)} /></Field>
              <Field label="Allowed directions"><div className="segmented-control direction-control">{(['BOTH', 'BUY', 'SELL'] as const).map((value) => <button type="button" key={value} className={draft.direction === value ? 'active' : ''} onClick={() => update('direction', value)}>{value === 'BOTH' ? 'Long & short' : value === 'BUY' ? 'Long only' : 'Short only'}</button>)}</div></Field>
            </div>
          </section>

          <section className="card form-section">
            <div className="form-section-heading"><span><TrendingUp size={18} /></span><div><h2>Trend & momentum</h2><p>All conditions must align on the same closed candle.</p></div></div>
            <div className="form-grid three-columns">
              <NumberField label="Fast EMA" hint="period" value={draft.fastEma} min={2} max={100} onChange={(value) => update('fastEma', value)} />
              <NumberField label="Slow EMA" hint="period" value={draft.slowEma} min={5} max={200} onChange={(value) => update('slowEma', value)} />
              <NumberField label="RSI period" value={draft.rsiPeriod} min={2} max={50} onChange={(value) => update('rsiPeriod', value)} />
              <NumberField label="Bullish RSI ≥" value={draft.rsiBuy} min={50} max={72} onChange={(value) => update('rsiBuy', value)} />
              <NumberField label="Bearish RSI ≤" value={draft.rsiSell} min={28} max={50} onChange={(value) => update('rsiSell', value)} />
              <NumberField label="Minimum confidence" hint="%" value={draft.minConfidence} min={50} max={95} onChange={(value) => update('minConfidence', value)} />
            </div>
            <div className="subsection-label">MACD CONFIRMATION</div>
            <div className="form-grid three-columns">
              <NumberField label="Fast period" value={draft.macdFast} min={2} max={50} onChange={(value) => update('macdFast', value)} />
              <NumberField label="Slow period" value={draft.macdSlow} min={5} max={100} onChange={(value) => update('macdSlow', value)} />
              <NumberField label="Signal period" value={draft.macdSignal} min={2} max={50} onChange={(value) => update('macdSignal', value)} />
            </div>
          </section>

          <section className="card form-section">
            <div className="form-section-heading"><span><ShieldCheck size={18} /></span><div><h2>Risk & target rules</h2><p>Volatility sets a risk-sizing reference; your R multiple sets the profit target. Stop and time exits are disabled.</p></div></div>
            <div className="form-grid three-columns">
              <NumberField label="ATR period" value={draft.atrPeriod} min={2} max={50} onChange={(value) => update('atrPeriod', value)} />
              <NumberField label="Risk-reference distance" hint="× ATR · sizing only" value={draft.stopAtr} min={0.2} max={5} step={0.1} onChange={(value) => update('stopAtr', value)} />
              <NumberField label="Reward : risk" hint="R" value={draft.rewardRisk} min={0.2} max={10} step={0.1} onChange={(value) => update('rewardRisk', value)} />
            </div>
            <div className="range-field"><div><span>Risk per trade</span><strong>{draft.riskPercent.toFixed(1)}% <small>of current equity</small></strong></div><input aria-label="Risk per trade" type="range" min="0.1" max="5" step="0.1" value={draft.riskPercent} onChange={(event) => update('riskPercent', Number(event.target.value))} /><div className="range-labels"><span>Conservative · 0.1%</span><span>Aggressive · 5%</span></div></div>
          </section>
          <div className="strategy-mobile-save"><button className="button primary" disabled={!dirty} onClick={save}><Save size={16} />Save strategy</button></div>
        </div>

        <aside className="strategy-preview-stack">
          <section className="card rule-preview-card">
            <div className="card-header"><div><span className="eyebrow">LIVE RULE PREVIEW</span><h2>{draft.name || 'Untitled strategy'}</h2></div><span className={`preview-status ${dirty ? 'draft' : ''}`}>{dirty ? 'Unsaved draft' : 'Active rules'}</span></div>
            <div className="plain-rule-list">
              <div><span><TrendingUp size={16} /></span><p>For a <strong>BUY</strong>, price and EMA {draft.fastEma} must be above EMA {draft.slowEma}.</p></div>
              <div><span><Activity size={16} /></span><p>RSI must be <strong>≥ {draft.rsiBuy}</strong> for buys or <strong>≤ {draft.rsiSell}</strong> for sells, with matching MACD histogram direction.</p></div>
              <div><span><Crosshair size={16} /></span><p>Enter at candle close. Risk reference at <strong>{draft.stopAtr} × ATR</strong> (sizing only); profit target at <strong>{draft.rewardRisk}R</strong>. No stop or time exit.</p></div>
              <div><span><ShieldCheck size={16} /></span><p>Only show setups scoring at least <strong>{draft.minConfidence}%</strong>. Risk <strong>{draft.riskPercent}%</strong> in this original-strategy risk model.</p></div>
            </div>
          </section>
          <section className="card setup-preview-card">
            <div className="card-header"><div><h2>Setup preview</h2><p>Draft rules · latest closed candle · {sourceLabel}</p></div><PairBadge pair={pair} small /></div>
            <div className="setup-preview-market"><div><strong>{pair}</strong><span>{timeframe} · {formatPrice(candles[candles.length - 1].close, pair)}</span></div>{analysis.signal ? <DirectionBadge direction={analysis.signal.direction} /> : <span className="neutral-badge">NO SETUP</span>}</div>
            {analysis.signal ? <><div className="setup-preview-confidence"><span>Rule strength</span><strong>{analysis.signal.confidence}%</strong></div><div className="meter"><i style={{ width: `${analysis.signal.confidence}%` }} /></div><div className="setup-preview-levels"><span>Entry<strong>{formatPrice(analysis.signal.entry, pair)}</strong></span><span>Risk ref.<strong>{formatPrice(analysis.signal.stopLoss, pair)}</strong></span><span>Target<strong>{formatPrice(analysis.signal.takeProfit, pair)}</strong></span></div></> : <div className="setup-preview-empty"><Check size={18} /><p>No forced signals. This candle does not pass every draft rule.</p></div>}
          </section>
          <div className="strategy-tip"><Info size={17} /><p><strong>Avoid overfitting.</strong> Save your rules, test one period, then validate on a different out-of-sample EUR/USD period.</p></div>
        </aside>
      </div>
    </div>
  );
}
