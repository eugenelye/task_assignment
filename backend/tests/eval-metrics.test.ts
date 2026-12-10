import { describe, it, expect } from 'vitest';
import { summarise, isCorrect, type EvalItem, type ItemResult } from '../evals/metrics';

// The eval's scoring must be right, or every eval result would be misleading.
// These cases are small enough to check by hand.
const item = (id: string, group: string, expected: string[]): EvalItem =>
  ({ id, group, split: 'dev', expected, title: id });
const ok = (...skills: string[]) => ({ skills, ms: 100 });
const fail = { skills: [], error: 'boom', ms: 50 };

describe('eval metrics', () => {
  it('treats skills as a set (order does not matter) and failures as wrong', () => {
    const both = item('b', 'both', ['Frontend', 'Backend']);
    expect(isCorrect(both, ok('Backend', 'Frontend'))).toBe(true);
    expect(isCorrect(both, ok('Frontend'))).toBe(false);
    expect(isCorrect(both, fail)).toBe(false);
    expect(isCorrect(item('x', 'fe', ['Frontend']), ok())).toBe(false); // empty answer = failure (like the app)
  });

  it('computes exact match, failure, missing/extra rates, per-skill and per-group scores', () => {
    const results: ItemResult[] = [
      { item: item('fe', 'frontend', ['Frontend']),            attempts: [ok('Frontend'), ok('Frontend')] },          // 2 correct
      { item: item('be', 'backend',  ['Backend']),             attempts: [ok('Frontend', 'Backend'), fail] },          // extra, failure
      { item: item('fb', 'both',     ['Frontend', 'Backend']), attempts: [ok('Frontend'), ok('Backend', 'Frontend')] }, // missing, correct
    ];
    const s = summarise(results, ['Frontend', 'Backend']);

    expect(s.attempts).toBe(6);
    expect(s.exactMatch).toBeCloseTo(3 / 6);  // fe ×2 + fb once
    expect(s.failureRate).toBeCloseTo(1 / 6);
    // 5 answered attempts: 1 missing a skill (fb → Frontend only), 1 with an extra (be → +Frontend)
    expect(s.missingRate).toBeCloseTo(1 / 5);
    expect(s.extraRate).toBeCloseTo(1 / 5);

    // Frontend said 5×: needed in 4 (fe, fe, fb, fb) → tp 4, fp 1 (be). Never missed → fn 0.
    expect(s.perSkill.Frontend).toMatchObject({ tp: 4, fp: 1, fn: 0, recall: 1, precision: 0.8 });
    // Backend needed in 3 answered attempts (be once, fb twice); said in 2 of them → fn 1
    expect(s.perSkill.Backend).toMatchObject({ tp: 2, fp: 0, fn: 1 });
    expect(s.perSkill.Backend.recall).toBeCloseTo(2 / 3);

    expect(s.perGroup.frontend.exactMatch).toBe(1);
    expect(s.perGroup.backend.exactMatch).toBe(0);
    // Only "fe" answered the same way both times
    expect(s.consistency).toBeCloseTo(1 / 3);
    expect(s.misses.map((m) => m.id)).toEqual(['be', 'fb']);
  });

  it('returns 0 instead of NaN when there is nothing to divide by', () => {
    const s = summarise([{ item: item('fe', 'frontend', ['Frontend']), attempts: [fail] }], ['Frontend', 'Backend']);
    expect(s.missingRate).toBe(0);           // no answered attempts
    expect(s.perSkill.Backend.recall).toBe(0);
  });
});
