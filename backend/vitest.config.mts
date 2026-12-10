import { defineConfig } from 'vitest/config';

// .mts = "this file is an ES module" (it uses import/export). The rest of the backend
// is CommonJS (package.json has no "type": "module"), so a plain .ts config made Vite
// warn that its future native config loader would not understand this file.

// The database the tests use — the single source of truth.
// A SEPARATE database (htx_test) on the same Postgres server as development (htx_db):
// tests wipe their tables constantly, so dev data is never touched.
// TEST_DATABASE_URL can override it (e.g. in CI, or in Docker where the host is "db").
// tests/global-setup.ts reads it back from this config (project.config.env.DATABASE_URL).
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/htx_test';

export default defineConfig({
  test: {
    // Where test files live. Only files ending in .test.ts are treated as tests,
    // so helpers like tests/env.ts are not run as tests.
    include: ['tests/**/*.test.ts'],

    // Runs once before all tests: creates/resets the test database.
    globalSetup: ['./tests/global-setup.ts'],

    // Environment variables set inside every test worker BEFORE any test file
    // (and therefore before our app code) is imported.
    env: {
      // Makes src/services/llm/index.ts pick the MockLLMProvider —
      // no real Gemini calls, no API key needed, deterministic results.
      NODE_ENV: 'test',
      // Makes src/lib/prisma.ts connect to htx_test instead of htx_db.
      DATABASE_URL: TEST_DATABASE_URL,
      // No waiting between LLM retry attempts in tests (default is 1s).
      // Keeps the suite fast; the retry LOGIC is still fully exercised.
      LLM_RETRY_DELAY_MS: '0',
    },

    // Run test FILES one after another, not in parallel.
    // All files share one database; if two files ran at once, one file's
    // cleanup could delete rows another file is in the middle of using.
    fileParallelism: false,
  },
});
