import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import prisma from '../src/lib/prisma';
import { resetDatabase, seedBaseData, type BaseData } from './helpers/db';

// Tests for the test helpers themselves.
// Every later test file relies on resetDatabase + seedBaseData,
// so we prove here that they do exactly what we expect.
describe('test helpers', () => {
  // Holds the seeded rows for the current test. `let` because it is reassigned before each test.
  let data: BaseData;

  // beforeEach runs before EVERY `it` in this file:
  // wipe the DB, then insert the known data → every test starts identical.
  beforeEach(async () => {
    await resetDatabase();
    data = await seedBaseData();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('seeds the two skills', async () => {
    const skills = await prisma.skill.findMany({ orderBy: { id: 'asc' } });
    expect(skills.map((s) => s.name)).toEqual(['Frontend', 'Backend']);
  });

  it('seeds the four developers with the skills from the brief', async () => {
    const developers = await prisma.developer.findMany({
      orderBy: { id: 'asc' },
      include: { developerSkills: { include: { skill: true } } },
    });

    // Turn each developer into "Name: Skill1,Skill2" for an easy-to-read comparison
    const summary = developers.map(
      (d) => `${d.name}: ${d.developerSkills.map((ds) => ds.skill.name).sort().join(',')}`,
    );

    expect(summary).toEqual([
      'Alice: Frontend',
      'Bob: Backend',
      'Carol: Backend,Frontend',
      'Dave: Backend',
    ]);
  });

  it('returns the created rows so tests can refer to them by name', () => {
    expect(data.developers.carol.name).toBe('Carol');
    expect(data.skills.backend.name).toBe('Backend');
  });

  it('resets IDs, so every test sees the same IDs', () => {
    // RESTART IDENTITY → counters restart at 1 after every reset,
    // even though this is the 4th time beforeEach has run in this file.
    expect(data.skills.frontend.id).toBe(1);
    expect(data.developers.alice.id).toBe(1);
    expect(data.developers.dave.id).toBe(4);
  });

  it('removes tasks left over from a previous test', async () => {
    // Create a task, then reset + seed again (simulating the next test's beforeEach)
    await prisma.task.create({ data: { title: 'Leftover task' } });
    expect(await prisma.task.count()).toBe(1);

    await resetDatabase();
    await seedBaseData();

    expect(await prisma.task.count()).toBe(0);
    expect(await prisma.developer.count()).toBe(4); // re-seeded, no duplicates
  });
});
