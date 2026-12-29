import { useMemo } from 'react';
import { formatMoney, formatTime } from '../lib/format';

export default function EquityChart({ equity }: { equity: { time: number; balance: number }[] }) {
  const width = 900;
  const height = 250;
  const left = 18;
  const right = 84;
  const top = 20;
  const bottom = 38;
  const { path, area, min, max } = useMemo(() => {
    if (!equity.length) return { path: '', area: '', min: 0, max: 0 };
    const values = equity.map((point) => point.balance);
    const minimum = Math.min(...values);
    const maximum = Math.max(...values);
    const padding = (maximum - minimum || maximum * 0.02 || 1) * 0.15;
    const low = minimum - padding;
    const high = maximum + padding;
    const x = (index: number) => left + (index / Math.max(1, equity.length - 1)) * (width - left - right);
    const y = (value: number) => top + ((high - value) / (high - low)) * (height - top - bottom);
    const line = equity.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index)},${y(point.balance)}`).join(' ');
    return { path: line, area: `${line} L${x(equity.length - 1)},${height - bottom} L${left},${height - bottom} Z`, min: low, max: high };
  }, [equity]);

  if (equity.length < 2) return <div className="equity-empty">Run a backtest with valid setups to see the equity curve.</div>;
  const x = (index: number) => left + (index / Math.max(1, equity.length - 1)) * (width - left - right);
  const y = (value: number) => top + ((max - value) / (max - min || 1)) * (height - top - bottom);
  const last = equity[equity.length - 1];

  return (
    <svg className="equity-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Backtest equity curve">
      <defs><linearGradient id="equity-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#238b70" stopOpacity="0.22" /><stop offset="100%" stopColor="#238b70" stopOpacity="0" /></linearGradient></defs>
      {Array.from({ length: 5 }, (_, index) => {
        const value = max - (index / 4) * (max - min);
        const lineY = top + (index / 4) * (height - top - bottom);
        return <g key={index}><line x1={left} x2={width - right} y1={lineY} y2={lineY} className="chart-grid-line" /><text x={width - right + 10} y={lineY + 4} className="chart-axis-label">{formatMoney(value)}</text></g>;
      })}
      <path d={area} fill="url(#equity-fill)" />
      <path d={path} className="equity-line" />
      {equity.map((point, index) => index === 0 || index === equity.length - 1 ? <circle key={point.time} cx={x(index)} cy={y(point.balance)} r={4} className="equity-point" /> : null)}
      <text x={left} y={height - 10} className="chart-axis-label">{formatTime(equity[0].time)}</text>
      <text x={width - right - 90} y={height - 10} className="chart-axis-label">{formatTime(last.time)}</text>
    </svg>
  );
}
