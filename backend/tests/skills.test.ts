import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import prisma from '../src/lib/prisma';
import { resetDatabase, seedBaseData, type BaseData } from './helpers/db';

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

describe('GET /api/skills', () => {
  it('lists all skills alphabetically', async () => {
    const res = await request(app).get('/api/skills');

    expect(res.status).toBe(200);
    expect(res.body.map((s: { name: string }) => s.name)).toEqual(['Backend', 'Frontend']);
  });
});

describe('GET /api/skills/:id', () => {
  it('returns the skill with the developers who have it', async () => {
    const res = await request(app).get(`/api/skills/${data.skills.frontend.id}`);

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Frontend');
    const developers = res.body.developerSkills
      .map((ds: { developer: { name: string } }) => ds.developer.name)
      .sort();
    expect(developers).toEqual(['Alice', 'Carol']); // brief 1.2: the two Frontend developers
  });

  it('returns the tasks that require the skill', async () => {
    await request(app)
      .post('/api/tasks')
      .send({ title: 'Audit log API', skillIds: [data.skills.backend.id] });
    await request(app)
      .post('/api/tasks')
      .send({ title: 'Homepage', skillIds: [data.skills.frontend.id] });

    const res = await request(app).get(`/api/skills/${data.skills.backend.id}`);

    const tasks = res.body.taskSkills.map((ts: { task: { title: string } }) => ts.task.title);
    expect(tasks).toEqual(['Audit log API']); // only the Backend task
  });

  it('returns 404 for a skill that does not exist', async () => {
    const res = await request(app).get(`/api/skills/${MISSING_ID}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Skill not found');
  });

  it.each(['abc', '1.5', '0', '-1'])('returns 400 for an invalid id: %s', async (badId) => {
    const res = await request(app).get(`/api/skills/${badId}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Invalid skill id/);
  });

  it('returns a generic 500 when something unexpected fails', async () => {
    vi.spyOn(prisma.skill, 'findMany').mockRejectedValue(new Error('db down at /Users/x.ts'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app).get('/api/skills');

    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal server error');
    expect(console.error).toHaveBeenCalled();
  });
});
