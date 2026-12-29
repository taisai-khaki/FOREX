import type { Candle, Direction } from '../types';
import type { ObservedEconomicEvent } from './economicCalendar';
import { ruleTimeframeMilliseconds, type RuleTimeframe } from './ruleCatalog';

export interface PublicRuleContext {
  candles: Candle[];
  index: number;
  timeframe: RuleTimeframe;
  calendar: ObservedEconomicEvent[];
  calendarReady: boolean;
  now: number;
}

export interface PublicRuleSignal {
  direction: Direction;
  price: number;
  timestamp: number;
  reasons: string[];
  stopLoss?: number;
  takeProfit?: number | null;
  approximation: boolean;
}

export interface PublicRuleEvaluation {
  status: 'signal' | 'none' | 'insufficient' | 'blocked';
  signal?: PublicRuleSignal;
  reason?: string;
}

export type PublicRuleEvaluator = (context: PublicRuleContext) => PublicRuleEvaluation;

export const publicNone = (reason = 'No setup on this closed candle.'): PublicRuleEvaluation => ({ status: 'none', reason });
export const publicInsufficient = (reason: string): PublicRuleEvaluation => ({ status: 'insufficient', reason });
export const publicBlocked = (reason: string): PublicRuleEvaluation => ({ status: 'blocked', reason });

export function publicSignal(
  context: PublicRuleContext,
  direction: Direction,
  price: number,
  reasons: string[],
  options: { timestamp?: number; stopLoss?: number; takeProfit?: number | null; approximation?: boolean } = {},
): PublicRuleEvaluation {
  const candle = context.candles[context.index];
  if (!candle || !Number.isFinite(price) || price <= 0) return publicInsufficient('A valid closed-candle price is required.');
  return {
    status: 'signal',
    signal: {
      direction,
      price,
      timestamp: options.timestamp ?? candle.time + ruleTimeframeMilliseconds(context.timeframe),
      reasons,
      stopLoss: options.stopLoss,
      takeProfit: options.takeProfit,
      approximation: options.approximation ?? true,
    },
  };
}
