import type { Developer, Skill } from '@prisma/client';
import prisma from '../../src/lib/prisma';

// ─── resetDatabase ────────────────────────────────────────────────────────────
// Empties every table so each test starts from a blank database.
//
// TRUNCATE is Postgres's "delete all rows" command. It is much faster than
// DELETE FROM because it does not scan rows one by one.
//   RESTART IDENTITY → reset the auto-increment counters, so new rows start at id 1 again
//   CASCADE          → also empty any table that references these tables by foreign key
//                      (all our tables are already listed; CASCADE is a safety net
//                      in case a table is added later and forgotten here)
// All tables are listed in ONE statement, so Postgres handles the foreign-key
// order itself (e.g. task_skills references tasks and skills).
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRaw`
    TRUNCATE TABLE task_skills, developer_skills, tasks, developers, skills
    RESTART IDENTITY CASCADE
  `;
}

// ─── waitForSkillInference ────────────────────────────────────────────────────
// Creating a task WITHOUT skills starts a background LLM job (setImmediate in
// src/services/tasks.ts). The HTTP response comes back before that job finishes.
//
// This helper waits until no task is still 'identifying', i.e. every background
// job has saved its result. Used:
//   - inside tests, before checking inferred skills
//   - in afterEach, so no background job is still running when the next test's
//     resetDatabase() empties the tables underneath it
//
// It "polls": check the DB, if not done wait 20ms, check again — up to timeoutMs.
export async function waitForSkillInference(timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const pending = await prisma.task.count({ where: { skillsStatus: 'identifying' } });
    if (pending === 0) return;
    // Pause 20ms without blocking Node: a Promise that resolves when the timer fires
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  throw new Error(`Skill inference did not finish within ${timeoutMs}ms`);
}

// ─── seedBaseData ─────────────────────────────────────────────────────────────
// Inserts the same skills and developers the brief asks for (Part 1.2):
//   Alice → Frontend, Bob → Backend, Carol → Frontend + Backend, Dave → Backend
//
// Returns the created rows, so tests can use real IDs by name, e.g.
//   data.developers.alice.id   instead of guessing   1
// This keeps tests readable and stops them breaking if insert order ever changes.

export interface BaseData {
  skills: {
    frontend: Skill;
    backend: Skill;
  };
  developers: {
    alice: Developer;
    bob: Developer;
    carol: Developer;
    dave: Developer;
  };
}

export async function seedBaseData(): Promise<BaseData> {
  const frontend = await prisma.skill.create({ data: { name: 'Frontend' } });
  const backend  = await prisma.skill.create({ data: { name: 'Backend' } });

  // Small local helper: create a developer with the given skills.
  // The nested `developerSkills: { create: [...] }` inserts the join-table rows
  // (developer_skills) in the same operation — same pattern as prisma/seed.ts.
  const createDeveloper = (name: string, skills: Skill[]) =>
    prisma.developer.create({
      data: {
        name,
        developerSkills: { create: skills.map((s) => ({ skillId: s.id })) },
      },
    });

  // Created one at a time (not in parallel) so IDs are always in this order.
  const alice = await createDeveloper('Alice', [frontend]);
  const bob   = await createDeveloper('Bob',   [backend]);
  const carol = await createDeveloper('Carol', [frontend, backend]);
  const dave  = await createDeveloper('Dave',  [backend]);

  return {
    skills:     { frontend, backend },
    developers: { alice, bob, carol, dave },
  };
}
