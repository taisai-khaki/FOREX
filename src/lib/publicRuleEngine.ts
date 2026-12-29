import { PUBLIC_ECONOMIC_EVALUATORS } from './publicEconomicRules';
import { PUBLIC_SESSION_EVALUATORS } from './publicSessionRules';
import { publicBlocked, type PublicRuleContext, type PublicRuleEvaluation, type PublicRuleEvaluator } from './publicRuleTypes';

export const PUBLIC_SIGNAL_ONLY_EVALUATORS: Readonly<Partial<Record<number, PublicRuleEvaluator>>> = {
  ...PUBLIC_SESSION_EVALUATORS,
  ...PUBLIC_ECONOMIC_EVALUATORS,
};

export const PUBLIC_SIGNAL_ONLY_RULE_IDS = Object.keys(PUBLIC_SIGNAL_ONLY_EVALUATORS).map(Number).sort((a, b) => a - b);
export const PUBLIC_CALENDAR_RULE_IDS: ReadonlySet<number> = new Set([1, 2, 16, 17, 18, 61, 62, 63, 64]);

export const PUBLIC_MINIMUM_BARS: Readonly<Partial<Record<number, number>>> = {
  1: 60, 2: 60, 7: 60, 8: 60, 9: 132, 10: 132, 11: 60, 12: 60,
  16: 110, 17: 110, 18: 60, 25: 60, 61: 60, 62: 60, 63: 60, 64: 60,
};

export function hasPublicSignalEvaluator(ruleId: number): boolean {
  return Boolean(PUBLIC_SIGNAL_ONLY_EVALUATORS[ruleId]);
}

export function evaluatePublicRule(ruleId: number, context: PublicRuleContext): PublicRuleEvaluation {
  const evaluator = PUBLIC_SIGNAL_ONLY_EVALUATORS[ruleId];
  return evaluator ? evaluator(context) : publicBlocked(`Rule ${ruleId} has no public-data signal-only evaluator.`);
}
