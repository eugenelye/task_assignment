import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import prisma from '../src/lib/prisma';
import { resetDatabase } from './helpers/db';

// A small "smoke test" that proves the test setup itself works:
// the environment variables are applied, the app loads, and the test DB is reachable.
describe('test environment', () => {
  // Start from empty tables. Test files run one after another and share the DB,
  // so another file (e.g. helpers.test.ts) may have left rows behind.
  // Never rely on the order test files run in.
  beforeAll(async () => {
    await resetDatabase();
  });

  // Close the DB connection after this file so Vitest can exit cleanly.
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('runs with NODE_ENV=test and the htx_test database', () => {
    expect(process.env.NODE_ENV).toBe('test');
    expect(process.env.DATABASE_URL).toMatch(/\/htx_test$/);
  });

  it('connects to the test database with the migrated schema', async () => {
    // resetDatabase emptied the tables — and the query succeeding proves they exist (migrations ran).
    expect(await prisma.skill.count()).toBe(0);
  });

  it('serves GET /api/health', async () => {
    // request(app) starts the Express app on a random free port just for this call —
    // no need to run `npm run dev` first.
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('answers an unknown path with a JSON 404, not an HTML page', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toEqual({ error: 'Not found: GET /api/nope' });
  });
});
