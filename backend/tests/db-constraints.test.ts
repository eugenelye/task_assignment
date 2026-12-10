import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import prisma from '../src/lib/prisma';
import { resetDatabase, seedBaseData, type BaseData } from './helpers/db';

// These tests talk to the DATABASE directly with raw SQL, going around the API.
// They prove the rules hold even if someone skips our code (a bug, a script,
// someone typing in psql): this is the "defence in depth" layer.
//   - the trigger enforce_task_assignee_skills (Part 1 migration)
//   - the CHECK constraints on status / skills_status (add_status_checks migration)
//
// $executeRaw`...` is a tagged template: the ${values} are sent as query
// parameters ($1, $2, ...), never pasted into the SQL text, so no SQL injection.

let data: BaseData;

beforeEach(async () => {
  await resetDatabase();
  data = await seedBaseData();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// Creates a task that requires the given skill (through Prisma, the normal way).
async function createTaskRequiring(skillId: number) {
  return prisma.task.create({
    data: { title: 'Build the API', taskSkills: { create: [{ skillId }] } },
  });
}

describe('trigger enforce_task_assignee_skills', () => {
  it('rejects a raw SQL assignment of a developer who lacks a required skill', async () => {
    const task = await createTaskRequiring(data.skills.backend.id);

    // Alice has only Frontend; the task needs Backend
    await expect(
      prisma.$executeRaw`UPDATE tasks SET developer_id = ${data.developers.alice.id} WHERE id = ${task.id}`,
    ).rejects.toThrow(/does not have all skills required by task/);

    // The row was not changed
    const after = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(after.developerId).toBeNull();
  });

  it('allows a developer who has every required skill, and allows unassigning', async () => {
    const task = await createTaskRequiring(data.skills.backend.id);

    await prisma.$executeRaw`UPDATE tasks SET developer_id = ${data.developers.bob.id} WHERE id = ${task.id}`;
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).developerId)
      .toBe(data.developers.bob.id);

    await prisma.$executeRaw`UPDATE tasks SET developer_id = NULL WHERE id = ${task.id}`;
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).developerId)
      .toBeNull();
  });
});

describe('CHECK constraints on tasks', () => {
  it('rejects a status that is not To-do, In-progress or Done', async () => {
    const task = await createTaskRequiring(data.skills.frontend.id);

    await expect(
      prisma.$executeRaw`UPDATE tasks SET status = 'Banana' WHERE id = ${task.id}`,
    ).rejects.toThrow(/tasks_status_check/);
  });

  it('rejects a skills_status that is not ready, identifying or failed', async () => {
    const task = await createTaskRequiring(data.skills.frontend.id);

    await expect(
      prisma.$executeRaw`UPDATE tasks SET skills_status = 'maybe' WHERE id = ${task.id}`,
    ).rejects.toThrow(/tasks_skills_status_check/);
  });

  it('accepts every allowed value', async () => {
    const task = await createTaskRequiring(data.skills.frontend.id);

    for (const status of ['To-do', 'In-progress', 'Done']) {
      await prisma.$executeRaw`UPDATE tasks SET status = ${status} WHERE id = ${task.id}`;
    }
    for (const skillsStatus of ['ready', 'identifying', 'failed']) {
      await prisma.$executeRaw`UPDATE tasks SET skills_status = ${skillsStatus} WHERE id = ${task.id}`;
    }
  });
});
