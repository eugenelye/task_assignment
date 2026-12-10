import { execSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';

// Vitest runs this function ONCE, before any test file starts.
// Its job: make sure the test database exists and has the latest schema.
//
// Vitest passes in the project; project.config.env holds the `env` values from
// vitest.config.mts — so the test database URL is defined in ONE place (the config).
export default function setup(project: TestProject) {
  const TEST_DATABASE_URL = project.config.env.DATABASE_URL;
  if (!TEST_DATABASE_URL) {
    throw new Error('DATABASE_URL is missing from the test env in vitest.config.mts');
  }

  // Safety guard: refuse to run against anything that is not a *_test database.
  // `migrate reset` below DROPS every table — pointing it at htx_db by mistake
  // would delete all your development data.
  const dbName = new URL(TEST_DATABASE_URL).pathname.slice(1); // "/htx_test" → "htx_test"
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against "${dbName}": the database name must end with "_test".`,
    );
  }

  // `prisma migrate reset`:
  //   1. creates the database if it does not exist yet
  //   2. drops every table in it
  //   3. re-applies all migrations from prisma/migrations in order
  // So every test run starts from a freshly built, empty schema.
  //   --force          → skip the "are you sure?" prompt (no human to answer it)
  //   --skip-seed      → don't run prisma/seed.ts; tests insert their own data
  //   --skip-generate  → the Prisma client is already generated; don't redo it
  execSync('npx prisma migrate reset --force --skip-seed --skip-generate', {
    // Pass the test URL to the Prisma CLI via its environment.
    // ...process.env keeps PATH etc. so `npx` can still be found.
    // PRISMA_HIDE_UPDATE_MESSAGE hides the "update available" banner — we pin 6.12.0 on purpose.
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
    // 'inherit' shows Prisma's output in the terminal — useful if a migration fails.
    stdio: 'inherit',
  });
}
