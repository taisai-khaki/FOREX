import { useMemo, useState, type MouseEvent } from 'react';
import { Maximize2 } from 'lucide-react';
import type { Candle, Pair, Signal } from '../types';
import { ema } from '../lib/indicators';
import { formatPrice, formatTime } from '../lib/format';

interface CandleChartProps {
  candles: Candle[];
  pair: Pair;
  fastPeriod: number;
  slowPeriod: number;
  signal?: Signal | null;
  onExpand?: () => void;
  expanded?: boolean;
}

const WIDTH = 960;
const HEIGHT = 360;
const LEFT = 14;
const RIGHT = 78;
const TOP = 18;
const PLOT_BOTTOM = 296;

export default function CandleChart({ candles, pair, fastPeriod, slowPeriod, signal, onExpand, expanded = false }: CandleChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const visible = useMemo(() => candles.slice(expanded ? -180 : -90), [candles, expanded]);
  const fast = useMemo(() => ema(visible.map((candle) => candle.close), fastPeriod), [visible, fastPeriod]);
  const slow = useMemo(() => ema(visible.map((candle) => candle.close), slowPeriod), [visible, slowPeriod]);

  const { min, max } = useMemo(() => {
    let low = Math.min(...visible.map((candle) => candle.low));
    let high = Math.max(...visible.map((candle) => candle.high));
    if (signal) {
      low = Math.min(low, signal.stopLoss);
      high = Math.max(high, signal.takeProfit);
    }
    const padding = (high - low || high * 0.001) * 0.1;
    return { min: low - padding, max: high + padding };
  }, [visible, signal]);

  if (!visible.length) return <div className="chart-empty">No candle data available.</div>;
  const plotWidth = WIDTH - LEFT - RIGHT;
  const plotHeight = PLOT_BOTTOM - TOP;
  const step = plotWidth / visible.length;
  const candleWidth = Math.max(2, Math.min(9, step * 0.58));
  const x = (index: number) => LEFT + index * step + step / 2;
  const y = (value: number) => TOP + ((max - value) / (max - min || 1)) * plotHeight;
  const linePath = (values: number[]) => {
    let started = false;
    return values.map((value, index) => {
      if (!Number.isFinite(value)) return '';
      const command = started ? 'L' : 'M';
      started = true;
      return `${command}${x(index).toFixed(2)},${y(value).toFixed(2)}`;
    }).join(' ');
  };
  const last = visible[visible.length - 1];
  const hoveredCandle = hovered === null ? null : visible[hovered];

  const handleMove = (event: MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const index = Math.max(0, Math.min(visible.length - 1, Math.floor((svgX - LEFT) / step)));
    setHovered(index);
  };

  const tooltipX = hovered === null ? 0 : Math.min(WIDTH - RIGHT - 178, Math.max(LEFT, x(hovered) + 12));
  const tooltipY = 28;

  return (
    <div className="candle-chart">
      <div className="chart-toolbar">
        <div className="chart-legend">
          <span><i className="legend-candle" />OHLC</span>
          <span><i className="legend-line fast" />EMA {fastPeriod}</span>
          <span><i className="legend-line slow" />EMA {slowPeriod}</span>
        </div>
        <div className="chart-toolbar-right">
          <span>{visible.length} candles</span>
          {onExpand && <button className="icon-button subtle" onClick={onExpand} aria-label="Expand chart"><Maximize2 size={15} /></button>}
        </div>
      </div>
      <svg
        className="chart-svg"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${pair} candlestick chart with EMA ${fastPeriod} and EMA ${slowPeriod}`}
        onMouseMove={handleMove}
        onMouseLeave={() => setHovered(null)}
      >
        {Array.from({ length: 6 }, (_, index) => {
          const value = max - (index / 5) * (max - min);
          const lineY = TOP + (index / 5) * plotHeight;
          return (
            <g key={index}>
              <line x1={LEFT} x2={WIDTH - RIGHT} y1={lineY} y2={lineY} className="chart-grid-line" />
              <text x={WIDTH - RIGHT + 10} y={lineY + 4} className="chart-axis-label">{formatPrice(value, pair)}</text>
            </g>
          );
        })}
        {Array.from({ length: 6 }, (_, index) => {
          const candleIndex = Math.min(visible.length - 1, Math.floor((index / 5) * (visible.length - 1)));
          const labelX = Math.min(WIDTH - RIGHT - 40, Math.max(LEFT, x(candleIndex) - 28));
          return <text key={index} x={labelX} y={352} className="chart-axis-label">{formatTime(visible[candleIndex].time).split(', ').join(' · ')}</text>;
        })}

        {visible.map((candle, index) => {
          const rising = candle.close >= candle.open;
          const colorClass = rising ? 'candle-up' : 'candle-down';
          const bodyY = y(Math.max(candle.open, candle.close));
          const bodyHeight = Math.max(1.2, Math.abs(y(candle.open) - y(candle.close)));
          const volumeHeight = (candle.volume / Math.max(...visible.map((item) => item.volume))) * 24;
          return (
            <g key={candle.time} className={colorClass}>
              <line x1={x(index)} x2={x(index)} y1={y(candle.high)} y2={y(candle.low)} className="candle-wick" />
              <rect x={x(index) - candleWidth / 2} y={bodyY} width={candleWidth} height={bodyHeight} rx={Math.min(1, candleWidth / 4)} className="candle-body" />
              <rect x={x(index) - candleWidth / 2} y={338 - volumeHeight} width={candleWidth} height={volumeHeight} className="volume-bar" />
            </g>
          );
        })}

        <path d={linePath(slow)} className="ema-path ema-slow" />
        <path d={linePath(fast)} className="ema-path ema-fast" />

        {signal && (
          <g className="signal-levels">
            {([
              ['TP', signal.takeProfit, 'target-level'],
              ['ENTRY', signal.entry, 'entry-level'],
              ['RISK REF', signal.stopLoss, 'stop-level'],
            ] as const).map(([label, value, className]) => (
              <g key={label} className={className}>
                <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(value)} y2={y(value)} />
                <text x={LEFT + 7} y={y(value) - 6}>{label} · {formatPrice(value, pair)}</text>
              </g>
            ))}
          </g>
        )}

        <line x1={LEFT} x2={WIDTH - RIGHT + 4} y1={y(last.close)} y2={y(last.close)} className="last-price-line" />
        <rect x={WIDTH - RIGHT + 4} y={y(last.close) - 10} width={RIGHT - 8} height={20} rx={4} className="last-price-bg" />
        <text x={WIDTH - RIGHT + 10} y={y(last.close) + 4} className="last-price-text">{formatPrice(last.close, pair)}</text>

        {hovered !== null && hoveredCandle && (
          <g className="chart-crosshair">
            <line x1={x(hovered)} x2={x(hovered)} y1={TOP} y2={338} />
            <circle cx={x(hovered)} cy={y(hoveredCandle.close)} r={4} />
            <g transform={`translate(${tooltipX}, ${tooltipY})`} className="chart-tooltip">
              <rect width={170} height={100} rx={8} />
              <text x={12} y={20} className="tooltip-time">{formatTime(hoveredCandle.time)}</text>
              <text x={12} y={42}>O <tspan x={48}>{formatPrice(hoveredCandle.open, pair)}</tspan></text>
              <text x={12} y={60}>H <tspan x={48}>{formatPrice(hoveredCandle.high, pair)}</tspan></text>
              <text x={12} y={78}>L <tspan x={48}>{formatPrice(hoveredCandle.low, pair)}</tspan></text>
              <text x={92} y={42}>C <tspan x={116}>{formatPrice(hoveredCandle.close, pair)}</tspan></text>
              <text x={92} y={60}>Vol <tspan x={122}>{hoveredCandle.volume}</tspan></text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
