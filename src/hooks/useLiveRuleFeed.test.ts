import { describe, expect, it } from 'vitest';
import { RULE_CATALOG } from '../lib/ruleCatalog';
import { PUBLIC_LIVE_TIMEFRAMES } from './useLiveRuleFeed';

describe('public live timeframe declaration', () => {
  it('polls every declared rule timeframe except explicitly unsupported H2', () => {
    const declared = new Set(RULE_CATALOG.flatMap((rule) => rule.timeframes));
    const expected = [...declared].filter((timeframe) => timeframe !== '2h').sort();
    expect([...PUBLIC_LIVE_TIMEFRAMES].sort()).toEqual(expected);
    expect(PUBLIC_LIVE_TIMEFRAMES).not.toContain('2h');
  });
});
