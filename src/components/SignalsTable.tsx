import { ArrowUpRight, Radio } from 'lucide-react';
import type { DataKind, SignalCenterTimeframeView, Trade } from '../types';
import { formatPrice, formatTime } from '../lib/format';
import { DirectionBadge, EmptyState, PairBadge, StatusPill } from './ui';

function sourceLabel(kind: DataKind | null | undefined): string {
  return kind === 'biquote' ? 'Biquote' : kind === 'csv' ? 'CSV · imported' : kind === 'demo' ? 'Demo · simulated' : 'Unavailable';
}

export default function SignalsTable({ trades, onSelect, compact = false, frames }: {
  trades: Trade[];
  onSelect: (trade: Trade) => void;
  compact?: boolean;
  /** When supplied, Signal center gets explicit timeframe and per-row provenance columns. */
  frames?: SignalCenterTimeframeView[];
}) {
  if (!trades.length) {
    return <EmptyState icon={<Radio size={24} />} title="No detector events yet" description="Adjust the strategy thresholds or choose another timeframe. The scanner will only show EUR/USD setups that pass every rule." />;
  }
  const showProvenance = frames !== undefined;
  const frameByTimeframe = new Map(frames?.map((frame) => [frame.timeframe, frame]));
  return (
    <div className="table-scroll">
      <table className={`signals-table ${compact ? 'compact' : ''}`}>
        <thead><tr><th>Market</th>{showProvenance && <th>Timeframe</th>}<th>Side</th><th>Detected</th><th>Entry</th><th>Confidence</th><th>Outcome</th><th>Status</th>{showProvenance && <th>Source</th>}<th><span className="sr-only">Inspect</span></th></tr></thead>
        <tbody>
          {trades.map((trade) => {
            const frame = frameByTimeframe.get(trade.signal.timeframe);
            return (
              <tr key={trade.signal.id} data-timeframe={trade.signal.timeframe} onClick={() => onSelect(trade)} tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onSelect(trade); }}>
                <td><div className="table-market"><PairBadge pair={trade.signal.pair} small /><div><strong>{trade.signal.pair}</strong>{!showProvenance && <span>{trade.signal.timeframe}</span>}</div></div></td>
                {showProvenance && <td><span className="table-primary mono">{trade.signal.timeframe}</span></td>}
                <td><DirectionBadge direction={trade.signal.direction} /></td>
                <td><span className="table-primary">{formatTime(trade.signal.timestamp)}</span></td>
                <td><span className="mono table-primary">{formatPrice(trade.signal.entry, trade.signal.pair)}</span></td>
                <td><div className="confidence-cell"><strong>{trade.signal.confidence}%</strong><span><i style={{ width: `${trade.signal.confidence}%` }} /></span></div></td>
                <td><span className={`mono ${trade.pnlR > 0 ? 'profit-text' : trade.pnlR < 0 ? 'loss-text' : 'muted'}`}>{trade.status === 'active' ? '—' : `${trade.pnlR >= 0 ? '+' : ''}${trade.pnlR.toFixed(2)}R`}</span></td>
                <td><StatusPill status={trade.status} /></td>
                {showProvenance && <td><span className={`signal-source-label ${frame?.coverage ?? ''}`}>{sourceLabel(frame?.dataKind)}{frame?.coverage === 'stale' ? ' · stale' : ''}</span></td>}
                <td><button className="icon-button subtle row-action" aria-label={showProvenance ? `Inspect ${trade.signal.pair} ${trade.signal.timeframe} signal` : `Inspect ${trade.signal.pair} signal`} onClick={(event) => { event.stopPropagation(); onSelect(trade); }}><ArrowUpRight size={16} /></button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
