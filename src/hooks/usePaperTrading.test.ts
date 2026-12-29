import { afterEach, describe, expect, it, vi } from 'vitest';
import { RULE_CATALOG } from '../lib/ruleCatalog';
import type { SynchronizedSeries } from '../lib/ruleEngine';
import { getPaperEvaluationKey, loadEnabledRules } from './usePaperTrading';

function storage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
    clear: () => values.clear(),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('paper rule selection', () => {
  it('migrates the former four-rule default and older saved selections to all 72 IDs', () => {
    vi.stubGlobal('localStorage', storage({ 'pipwise-paper-rules': JSON.stringify([19, 26, 31, 43]) }));
    expect(loadEnabledRules()).toEqual(RULE_CATALOG.map((rule) => rule.id));
    expect(loadEnabledRules()).toHaveLength(72);
  });

  it('preserves a current-version selection, including visibly blocked definitions', () => {
    vi.stubGlobal('localStorage', storage({
      'pipwise-paper-rules-version': '2',
      'pipwise-paper-rules': JSON.stringify([19, 25, 25, 999, '29']),
    }));
    expect(loadEnabledRules()).toEqual([19, 25]);
  });

  it('falls back to all 72 for missing or malformed current-version storage', () => {
    vi.stubGlobal('localStorage', storage({ 'pipwise-paper-rules-version': '2' }));
    expect(loadEnabledRules()).toHaveLength(72);
    vi.stubGlobal('localStorage', storage({ 'pipwise-paper-rules-version': '2', 'pipwise-paper-rules': '{bad json' }));
    expect(loadEnabledRules()).toHaveLength(72);
  });
});

describe('paper evaluation version', () => {
  const synchronized = (stale = false): SynchronizedSeries => ({
    timeframe: '1h',
    stale,
    candles: [{ time: 3_600_000, open: 1.1, high: 1.2, low: 1, close: 1.1, volume: 1 }],
  });

  it('re-evaluates a base close when its delayed companion becomes fresh', () => {
    const pending = getPaperEvaluationKey('300000', null);
    const fresh = getPaperEvaluationKey('300000', synchronized());
    expect(pending).toBe('300000:none');
    expect(fresh).toBe('300000:1h:3600000:fresh');
    expect(fresh).not.toBe(pending);
  });

  it('marks a retained companion stale and leaves non-synchronized series unchanged', () => {
    expect(getPaperEvaluationKey('300000', synchronized(true))).toBe('300000:1h:3600000:stale');
    expect(getPaperEvaluationKey('300000', null)).toBe('300000:none');
    expect(getPaperEvaluationKey(null, synchronized())).toBeNull();
  });
});
