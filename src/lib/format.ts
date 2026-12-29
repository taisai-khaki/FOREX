import type { Pair } from '../types';

export const pairDigits: Record<Pair, number> = {
  'EUR/USD': 5,
};

export function formatPrice(value: number, pair: Pair): string {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(pairDigits[pair]);
}

export function formatCompactPrice(value: number, pair: Pair): string {
  return formatPrice(value, pair);
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

export function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
}

export function timeframeSeconds(timeframe: string): number {
  const units: Record<string, number> = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '1d': 86400 };
  return units[timeframe] ?? 3600;
}

export function formatQuoteAge(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return 'unknown';
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${Math.floor(seconds)}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}
