import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, X } from 'lucide-react';
import type { Pair } from '../types';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? 'brand-compact' : ''}`}>
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M9 5v22M23 3v24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <rect x="5" y="10" width="8" height="11" rx="1.5" fill="currentColor" />
          <rect x="19" y="7" width="8" height="13" rx="1.5" fill="currentColor" />
        </svg>
      </span>
      {!compact && <span className="brand-word">pipwise<span>.</span></span>}
    </div>
  );
}

export function PairBadge({ pair, small = false }: { pair: Pair; small?: boolean }) {
  const [base, quote] = pair.split('/');
  return (
    <span className={`pair-badge ${small ? 'pair-badge-small' : ''}`} aria-hidden="true">
      <span>{base.slice(0, 2)}</span><span>{quote.slice(0, 2)}</span>
    </span>
  );
}

export function DirectionBadge({ direction, showIcon = true }: { direction: 'BUY' | 'SELL'; showIcon?: boolean }) {
  return (
    <span className={`direction-badge ${direction.toLowerCase()}`}>
      {showIcon && (direction === 'BUY' ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />)}
      {direction}
    </span>
  );
}

export function Sparkline({ values, positive = true }: { values: number[]; positive?: boolean }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${28 - ((value - min) / range) * 24}`).join(' ');
  return (
    <svg className={`sparkline ${positive ? 'positive' : 'negative'}`} viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Toggle({ checked, onChange, label, disabled = false }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      className={`toggle ${checked ? 'is-on' : ''}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

export function Modal({ title, eyebrow, onClose, children, wide = false }: {
  title: string;
  eyebrow?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={20} /></button>
        </header>
        <div className="modal-body">{children}</div>
      </section>
    </div>
  );
}

export function StatusPill({ status }: { status: 'active' | 'target' | 'stop' | 'expired' }) {
  const labels = { active: 'Monitoring', target: 'Target hit', stop: 'Stop hit', expired: 'Time exit' };
  return <span className={`status-pill status-${status}`}><span />{labels[status]}</span>;
}

export function EmptyState({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return <div className="empty-state"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{description}</p></div>;
}
