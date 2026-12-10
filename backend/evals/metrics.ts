// Scoring for the skill-identification eval.
// Pure functions only (no network, no files), so they can be unit-tested
// (tests/eval-metrics.test.ts) — a bug here would make every eval result misleading.

export interface EvalItem {
  id: string;
  group: string; // brief | frontend | backend | both | ambiguous | messy | injection
  split: 'dev' | 'heldout';
  expected: string[]; // the correct skills, e.g. ["Frontend", "Backend"]
  title: string;
  note?: string;
}

// One call to the provider for one item.
// skills = what it answered; error = why it failed (thrown error, or an empty answer).
export interface Attempt {
  skills: string[];
  error?: string;
  ms: number; // how long the call took
}

export interface ItemResult {
  item: EvalItem;
  attempts: Attempt[]; // one per run (--runs)
}

export interface Summary {
  items: number;
  attempts: number;
  exactMatch: number; // share of ALL attempts with exactly the right skills (a failure counts as wrong)
  failureRate: number; // share of attempts that threw or answered nothing
  missingRate: number; // of the answered attempts: share missing at least one required skill (DANGEROUS)
  extraRate: number; // of the answered attempts: share with at least one skill too many (restrictive)
  consistency: number; // share of items where every run gave the identical answer
  perSkill: Record<string, { precision: number; recall: number; tp: number; fp: number; fn: number }>;
  perGroup: Record<string, { attempts: number; correct: number; exactMatch: number }>;
  latencyMs: { avg: number; p95: number; max: number };
  misses: { id: string; group: string; title: string; expected: string; answers: string[] }[];
}

// ["Backend", "Frontend"] and ["Frontend", "Backend"] are the same answer → compare sorted
export function answerKey(attempt: Attempt): string {
  if (attempt.error) return `ERROR: ${attempt.error}`;
  return [...attempt.skills].sort().join('+') || '(none)';
}

export function isFailure(attempt: Attempt): boolean {
  // The app treats an empty answer as a failed attempt too (services/tasks.ts), so the eval does the same
  return Boolean(attempt.error) || attempt.skills.length === 0;
}

export function isCorrect(item: EvalItem, attempt: Attempt): boolean {
  if (isFailure(attempt)) return false;
  return answerKey(attempt) === [...item.expected].sort().join('+');
}

// 0 when there is nothing to divide by (e.g. no Backend items in a small run) instead of NaN
const ratio = (a: number, b: number) => (b === 0 ? 0 : a / b);

export function summarise(results: ItemResult[], skills: string[]): Summary {
  const all = results.flatMap((r) => r.attempts.map((a) => ({ item: r.item, a })));
  const answered = all.filter(({ a }) => !isFailure(a));

  // Per skill: true positive = said it and it was needed; false positive = said it, not needed;
  // false negative = needed but not said. Precision = tp/(tp+fp), recall = tp/(tp+fn).
  const perSkill: Summary['perSkill'] = {};
  for (const skill of skills) {
    let tp = 0, fp = 0, fn = 0;
    for (const { item, a } of answered) {
      const said = a.skills.includes(skill);
      const needed = item.expected.includes(skill);
      if (said && needed) tp++;
      else if (said && !needed) fp++;
      else if (!said && needed) fn++;
    }
    perSkill[skill] = { precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn), tp, fp, fn };
  }

  const perGroup: Summary['perGroup'] = {};
  for (const { item, a } of all) {
    const g = (perGroup[item.group] ??= { attempts: 0, correct: 0, exactMatch: 0 });
    g.attempts++;
    if (isCorrect(item, a)) g.correct++;
  }
  for (const g of Object.values(perGroup)) g.exactMatch = ratio(g.correct, g.attempts);

  // p95 = the time 95% of calls were faster than (the slow tail, which an average hides)
  const times = all.map(({ a }) => a.ms).sort((x, y) => x - y);
  const p95 = times.length ? times[Math.ceil(0.95 * times.length) - 1] : 0;

  return {
    items: results.length,
    attempts: all.length,
    exactMatch: ratio(all.filter(({ item, a }) => isCorrect(item, a)).length, all.length),
    failureRate: ratio(all.length - answered.length, all.length),
    missingRate: ratio(answered.filter(({ item, a }) => item.expected.some((s) => !a.skills.includes(s))).length, answered.length),
    extraRate: ratio(answered.filter(({ item, a }) => a.skills.some((s) => !item.expected.includes(s))).length, answered.length),
    consistency: ratio(results.filter((r) => new Set(r.attempts.map(answerKey)).size === 1).length, results.length),
    perSkill,
    perGroup,
    latencyMs: {
      avg: Math.round(ratio(times.reduce((s, t) => s + t, 0), times.length)),
      p95,
      max: times.at(-1) ?? 0,
    },
    // Every item with at least one wrong attempt, with ALL its answers — the input for error analysis
    misses: results
      .filter((r) => r.attempts.some((a) => !isCorrect(r.item, a)))
      .map((r) => ({
        id: r.item.id,
        group: r.item.group,
        title: r.item.title,
        expected: [...r.item.expected].sort().join('+'),
        answers: r.attempts.map(answerKey),
      })),
  };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

// Human-readable report (printed to the terminal and saved as .md next to the .json)
export function toMarkdown(s: Summary, meta: Record<string, string | number>): string {
  const lines: string[] = [];
  lines.push(`# Skill eval — ${meta.label}`, '');
  lines.push(Object.entries(meta).map(([k, v]) => `**${k}:** ${v}`).join(' · '), '');
  lines.push('| Metric | Value |', '|---|---|');
  lines.push(`| Exact match | **${pct(s.exactMatch)}** (${s.attempts} attempts, ${s.items} items) |`);
  lines.push(`| Missing a required skill (dangerous) | ${pct(s.missingRate)} |`);
  lines.push(`| Extra skill (restrictive) | ${pct(s.extraRate)} |`);
  lines.push(`| Failure rate (error / empty) | ${pct(s.failureRate)} |`);
  lines.push(`| Consistency (same answer every run) | ${pct(s.consistency)} |`);
  lines.push(`| Latency avg / p95 / max | ${s.latencyMs.avg} / ${s.latencyMs.p95} / ${s.latencyMs.max} ms |`, '');
  lines.push('| Skill | Precision | Recall | tp / fp / fn |', '|---|---|---|---|');
  for (const [skill, m] of Object.entries(s.perSkill)) {
    lines.push(`| ${skill} | ${pct(m.precision)} | ${pct(m.recall)} | ${m.tp} / ${m.fp} / ${m.fn} |`);
  }
  lines.push('', '| Group | Exact match | Correct / attempts |', '|---|---|---|');
  for (const [group, g] of Object.entries(s.perGroup)) {
    lines.push(`| ${group} | ${pct(g.exactMatch)} | ${g.correct} / ${g.attempts} |`);
  }
  lines.push('', `## Misses (${s.misses.length})`, '');
  if (s.misses.length === 0) lines.push('None.');
  for (const m of s.misses) {
    lines.push(`- **${m.id}** (${m.group}) expected \`${m.expected}\`, got ${m.answers.map((a) => `\`${a}\``).join(', ')} — ${m.title}`);
  }
  return lines.join('\n') + '\n';
}
