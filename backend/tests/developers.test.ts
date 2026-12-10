import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import prisma from '../src/lib/prisma';
import { resetDatabase, seedBaseData, type BaseData } from './helpers/db';

// Turn a developer from the API into a sorted list of skill names, e.g. ['Backend', 'Frontend']
type ApiDeveloper = { developerSkills: { skill: { name: string } }[] };
const devSkillNames = (d: ApiDeveloper) => d.developerSkills.map((ds) => ds.skill.name).sort();

const MISSING_ID = 999_999;

let data: BaseData;

beforeEach(async () => {
  await resetDatabase();
  data = await seedBaseData();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('GET /api/developers', () => {
  it('lists all developers alphabetically, each with their skills (brief 1.2)', async () => {
    const res = await request(app).get('/api/developers');

    expect(res.status).toBe(200);
    // "Name: Skill,Skill" strings make the whole table easy to compare at once
    const summary = res.body.map(
      (d: ApiDeveloper & { name: string }) => `${d.name}: ${devSkillNames(d).join(',')}`,
    );
    expect(summary).toEqual([
      'Alice: Frontend',
      'Bob: Backend',
      'Carol: Backend,Frontend',
      'Dave: Backend',
    ]);
  });

  it('includes the tasks assigned to each developer', async () => {
    const task = await request(app)
      .post('/api/tasks')
      .send({ title: 'Homepage', skillIds: [data.skills.frontend.id] });
    await request(app)
      .put(`/api/tasks/${task.body.id}/assign`)
      .send({ developerId: data.developers.alice.id });

    const res = await request(app).get('/api/developers');

    const alice = res.body.find((d: { name: string }) => d.name === 'Alice');
    const bob   = res.body.find((d: { name: string }) => d.name === 'Bob');
    expect(alice.tasks.map((t: { title: string }) => t.title)).toEqual(['Homepage']);
    expect(bob.tasks).toEqual([]);
  });
});

describe('GET /api/developers/:id', () => {
  it('returns one developer with their skills', async () => {
    const res = await request(app).get(`/api/developers/${data.developers.carol.id}`);

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Carol');
    expect(devSkillNames(res.body)).toEqual(['Backend', 'Frontend']);
  });

  it('returns 404 for a developer that does not exist', async () => {
    const res = await request(app).get(`/api/developers/${MISSING_ID}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Developer not found');
  });

  it.each(['abc', '1.5', '0', '-1'])('returns 400 for an invalid id: %s', async (badId) => {
    const res = await request(app).get(`/api/developers/${badId}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Invalid developer id/);
  });

  it('returns a generic 500 when something unexpected fails', async () => {
    vi.spyOn(prisma.developer, 'findUnique').mockRejectedValue(new Error('db down at /Users/x.ts'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app).get(`/api/developers/${data.developers.alice.id}`);

    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal server error');
    expect(console.error).toHaveBeenCalled();
  });
});
