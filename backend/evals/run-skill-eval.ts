// Runs the skill-identification eval:  npm run eval -- [options]
//
//   --provider=mock|gemini   which LLM provider to test           (default: gemini)
//   --split=dev|heldout|all  which items to use                    (default: dev)
//   --runs=3                 calls per item (to measure consistency) (default: 3)
//   --concurrency=2          calls in flight at the same time       (default: 2)
//   --delay=1000             pause (ms) after each call, per worker  (default: 1000)
//   --label=baseline         name for this run in the report         (default: run)
//
// Calls provider.inferSkills() DIRECTLY — no database, no server — and makes ONE attempt per
// call (the app's 3 retries would hide failures). Saves evals/results/<time>_<provider>_<split>_<label>.{json,md}.
// Not part of `npm test`: it calls a real paid/quota-limited API and its answers vary between runs.

import 'dotenv/config'; // reads GEMINI_API_KEY from backend/.env (the key is never printed)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { GeminiProvider } from '../src/services/llm/gemini';
import { MockLLMProvider } from '../src/services/llm/mock';
import type { LLMProvider } from '../src/services/llm/provider';
import { isFailure, summarise, toMarkdown, type Attempt, type EvalItem, type ItemResult } from './metrics';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Gemini's free tier answers "429 Too Many Requests / RESOURCE_EXHAUSTED" when we go too fast.
// That says nothing about answer QUALITY, so we wait and try again instead of scoring it as a failure.
function isRateLimit(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /\b429\b|RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg);
}

async function callOnce(provider: LLMProvider, title: string, skills: string[]): Promise<Attempt & { waits: number }> {
  let waits = 0;
  for (;;) {
    const start = Date.now();
    try {
      const answer = await provider.inferSkills(title, skills);
      const attempt: Attempt = { skills: answer, ms: Date.now() - start };
      if (isFailure(attempt)) attempt.error = 'empty answer (no known skill)';
      return { ...attempt, waits };
    } catch (err) {
      if (isRateLimit(err) && waits < 5) {
        waits++;
        const pause = 10_000 * 2 ** (waits - 1); // 10s, 20s, 40s, 80s, 160s
        console.warn(`\n  rate limited — waiting ${pause / 1000}s (wait ${waits}/5)`);
        await sleep(pause);
        continue;
      }
      return { skills: [], error: err instanceof Error ? err.message.slice(0, 160) : String(err), ms: Date.now() - start, waits };
    }
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      provider: { type: 'string', default: 'gemini' },
      split: { type: 'string', default: 'dev' },
      runs: { type: 'string', default: '3' },
      concurrency: { type: 'string', default: '2' },
      delay: { type: 'string', default: '1000' },
      label: { type: 'string', default: 'run' },
    },
  });
  const runs = Number(values.runs);
  const concurrency = Number(values.concurrency);
  const delay = Number(values.delay);

  // ── Provider ──
  let provider: LLMProvider;
  if (values.provider === 'mock') provider = new MockLLMProvider();
  else if (values.provider === 'gemini') {
    if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set (backend/.env)');
    provider = new GeminiProvider(process.env.GEMINI_API_KEY);
  } else throw new Error(`Unknown --provider "${values.provider}" (use mock or gemini)`);

  // ── Dataset ──
  const dataset = JSON.parse(readFileSync(path.join(__dirname, 'skill-dataset.json'), 'utf8')) as {
    skills: string[];
    items: EvalItem[];
  };
  const items = dataset.items.filter((i) => values.split === 'all' || i.split === values.split);
  if (items.length === 0) throw new Error(`No items for --split=${values.split}`);

  // ── Run: a small worker pool. Jobs go run by run (all items once, then again…) ──
  const results: ItemResult[] = items.map((item) => ({ item, attempts: [] }));
  const jobs = Array.from({ length: runs }, () => results).flat();
  const total = jobs.length;
  let done = 0;
  let rateLimitWaits = 0;
  console.log(`Eval: ${values.provider} · ${values.split} (${items.length} items × ${runs} runs = ${total} calls) · concurrency ${concurrency}`);

  async function worker() {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { waits, ...attempt } = await callOnce(provider, job.item.title, dataset.skills);
      job.attempts.push(attempt);
      rateLimitWaits += waits;
      done++;
      process.stdout.write(done % 10 === 0 || done === total ? `${done}/${total}\n` : '.');
      if (delay > 0) await sleep(delay); // stay under the free tier's requests-per-minute limit
    }
  }
  const started = Date.now();
  await Promise.all(Array.from({ length: concurrency }, worker));

  // ── Report ──
  const summary = summarise(results, dataset.skills);
  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const meta = {
    label: values.label!,
    provider: values.provider!,
    split: values.split!,
    runs,
    date: new Date().toISOString(),
    duration: `${Math.round((Date.now() - started) / 1000)}s`,
    rateLimitWaits,
  };
  const markdown = toMarkdown(summary, meta);
  console.log('\n' + markdown);

  const dir = path.join(__dirname, 'results');
  mkdirSync(dir, { recursive: true });
  const base = path.join(dir, `${stamp}_${values.provider}_${values.split}_${values.label}`);
  writeFileSync(`${base}.json`, JSON.stringify({ meta, summary, results }, null, 2));
  writeFileSync(`${base}.md`, markdown);
  console.log(`Saved ${path.relative(process.cwd(), base)}.{json,md}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
