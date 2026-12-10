import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import prisma from '../src/lib/prisma';
import { llmProvider } from '../src/services/llm';
import { resumePendingInference } from '../src/services/tasks';
import {
  resetDatabase,
  seedBaseData,
  waitForSkillInference,
  type BaseData,
} from './helpers/db';

// ─── Small helpers for this file ──────────────────────────────────────────────

// The API returns skills as taskSkills: [{ skill: { name } }, ...].
// This turns that into a sorted list of names, e.g. ['Backend', 'Frontend'],
// so assertions are short and do not depend on row order.
type ApiTask = { taskSkills: { skill: { name: string } }[] };
const skillNames = (task: ApiTask) => task.taskSkills.map((ts) => ts.skill.name).sort();

// Create a task through the API and return the response body.
// Saves repeating request(app).post(...) in every test.
async function createTask(body: object) {
  const res = await request(app).post('/api/tasks').send(body);
  expect(res.status).toBe(201); // fail early with a clear message if creation broke
  return res.body;
}

// A task ID that will never exist (IDs restart at 1 after every reset)
const MISSING_ID = 999_999;

// ─── Setup ────────────────────────────────────────────────────────────────────

let data: BaseData;

beforeEach(async () => {
  await resetDatabase();
  data = await seedBaseData();
});

// Let any background LLM job finish before the next test wipes the tables,
// then undo every vi.spyOn so the next test gets the real mock LLM and console back
afterEach(async () => {
  await waitForSkillInference();
  vi.restoreAllMocks();
});

// Make the LLM fail on every call (like Gemini being down), and silence the
// expected console.warn / console.error lines. Returns the LLM spy.
function breakLLM() {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  return vi.spyOn(llmProvider, 'inferSkills').mockRejectedValue(new Error('Gemini is down'));
}

afterAll(async () => {
  await prisma.$disconnect();
});

// ─── POST /api/tasks ──────────────────────────────────────────────────────────

describe('POST /api/tasks — create', () => {
  it('creates a task with the skills the user chose', async () => {
    const task = await createTask({
      title: 'Write the README',
      skillIds: [data.skills.backend.id],
    });

    expect(task.title).toBe('Write the README');
    expect(task.status).toBe('To-do');        // default status
    expect(task.developer).toBeNull();        // brief: no developer needed at creation
    expect(task.skillsStatus).toBe('ready');  // skills given → no LLM call
    expect(skillNames(task)).toEqual(['Backend']);
  });

  // it.each runs the same test once per row — here, the three examples from the brief (Part 5.1)
  it.each([
    ['As a visitor, I want to see a responsive homepage so that I can easily navigate on both desktop and mobile devices.', ['Frontend']],
    ['As a system administrator, I want audit logs of all data access and modifications so that I can ensure compliance with data protection regulations and investigate any security incidents.', ['Backend']],
    ['As a logged-in user, I want to update my profile information and upload a profile picture so that my account details are accurate and personalized.', ['Backend', 'Frontend']],
  ])('infers skills with the LLM when none are given: %s', async (title, expected) => {
    const created = await createTask({ title });

    // The response is sent before the background job finishes, so skillsStatus may
    // still be 'identifying' — or already 'ready' if the (instant) mock won the race.
    expect(['identifying', 'ready']).toContain(created.skillsStatus);

    await waitForSkillInference();

    const res = await request(app).get(`/api/tasks/${created.id}`);
    expect(res.body.skillsStatus).toBe('ready');
    expect(skillNames(res.body)).toEqual(expected);
  });

  it('creates nested subtasks in one request', async () => {
    const task = await createTask({
      title: 'Profile feature',
      skillIds: [data.skills.frontend.id, data.skills.backend.id],
      subtasks: [
        {
          title: 'Profile API',
          skillIds: [data.skills.backend.id],
          subtasks: [{ title: 'Profile table', skillIds: [data.skills.backend.id] }],
        },
        { title: 'Profile page', skillIds: [data.skills.frontend.id] },
      ],
    });

    expect(task.subtasks.map((s: { title: string }) => s.title).sort()).toEqual([
      'Profile API',
      'Profile page',
    ]);
    const api = task.subtasks.find((s: { title: string }) => s.title === 'Profile API');
    expect(api.parentId).toBe(task.id);
    expect(api.subtasks[0].title).toBe('Profile table'); // grandchild
    expect(api.subtasks[0].parentId).toBe(api.id);
  });

  it('infers skills for subtasks created without skills (brief 5.3)', async () => {
    const task = await createTask({
      title: 'Parent with chosen skills',
      skillIds: [data.skills.frontend.id],
      subtasks: [{ title: 'Create the database migration' }], // no skills → LLM
    });

    await waitForSkillInference();

    const sub = await request(app).get(`/api/tasks/${task.subtasks[0].id}`);
    expect(sub.body.skillsStatus).toBe('ready');
    expect(skillNames(sub.body)).toEqual(['Backend']);
  });

  it('rejects a missing title with 400', async () => {
    const res = await request(app).post('/api/tasks').send({});
    expect(res.status).toBe(400);
    expect(res.body.error[0].path).toEqual(['title']); // Zod says which field failed
  });

  it('rejects an empty title with 400', async () => {
    const res = await request(app).post('/api/tasks').send({ title: '' });
    expect(res.status).toBe(400);
  });

  // Blank-title gap (found in Frontend Step 4): "   " has length 3, so min(1) alone let it through.
  it('rejects a title of only spaces with 400 and creates nothing', async () => {
    const res = await request(app).post('/api/tasks').send({ title: '   ' });

    expect(res.status).toBe(400);
    expect(res.body.error[0].message).toBe('Title is required');
    expect(await prisma.task.count()).toBe(0);
  });

  it('rejects a subtask whose title is only spaces, and creates nothing', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .send({ title: 'Parent', subtasks: [{ title: '\t \n' }] }); // tabs/newlines count as blank too

    expect(res.status).toBe(400);
    expect(res.body.error[0].path).toEqual(['subtasks', 0, 'title']); // points at the exact field
    expect(await prisma.task.count()).toBe(0);
  });

  it('saves titles without surrounding spaces', async () => {
    const task = await createTask({
      title: '  Write the README  ',
      skillIds: [data.skills.backend.id],
      subtasks: [{ title: ' Add API docs ', skillIds: [data.skills.backend.id] }],
    });

    expect(task.title).toBe('Write the README');
    expect(task.subtasks[0].title).toBe('Add API docs');
  });

  it('rejects an invalid subtask with 400 and creates nothing', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .send({ title: 'Parent', subtasks: [{ title: '' }] });

    expect(res.status).toBe(400);
    // Zod validates the WHOLE tree before anything is saved
    expect(await prisma.task.count()).toBe(0);
  });
});

// ─── Size limits on create ────────────────────────────────────────────────────
// Found in the backend walkthrough: one 84 kB request could create 6,000 tasks,
// each starting a background LLM call. Limits: 100 tasks per request (the root
// counts), 10 levels deep, titles up to 200 characters. Over a limit → 400, and
// nothing is saved, so no LLM job starts either.
describe('POST /api/tasks — size limits', () => {
  // A chain: Level 1 → Level 2 → … → Level n (each has one subtask)
  const chain = (levels: number): object =>
    Array.from({ length: levels }, (_, i) => levels - i).reduce<object | null>(
      (child, level) => ({ title: `Level ${level}`, ...(child ? { subtasks: [child] } : {}) }),
      null,
    )!;

  // A root with (total - 1) flat subtasks = `total` tasks in the request
  const flat = (total: number) => ({
    title: 'Root',
    skillIds: [data.skills.frontend.id],
    subtasks: Array.from({ length: total - 1 }, (_, i) => ({
      title: `Sub ${i + 1}`,
      skillIds: [data.skills.frontend.id],
    })),
  });

  it('accepts exactly 100 tasks in one request', async () => {
    const res = await request(app).post('/api/tasks').send(flat(100));
    expect(res.status).toBe(201);
    expect(await prisma.task.count()).toBe(100);
  });

  it('rejects 101 tasks with 400, saves nothing and starts no LLM job', async () => {
    const spy = vi.spyOn(llmProvider, 'inferSkills');
    const big = flat(101);
    // Without skills, every one of these would start an LLM call if it were saved
    big.subtasks.forEach((s) => delete (s as { skillIds?: number[] }).skillIds);

    const res = await request(app).post('/api/tasks').send(big);

    expect(res.status).toBe(400);
    expect(res.body.error[0].message).toBe('A request can create at most 100 tasks (this one has 101).');
    expect(await prisma.task.count()).toBe(0);
    expect(spy).not.toHaveBeenCalled();
  });

  it('accepts 10 levels and rejects 11 levels with 400', async () => {
    const ok = await request(app).post('/api/tasks').send(chain(10));
    expect(ok.status).toBe(201);
    await waitForSkillInference();

    const tooDeep = await request(app).post('/api/tasks').send(chain(11));
    expect(tooDeep.status).toBe(400);
    expect(tooDeep.body.error[0].message).toBe('Subtasks can be nested at most 10 levels deep (this one has 11).');
    expect(await prisma.task.count()).toBe(10); // only the first tree
  });

  it('accepts a 200-character title and rejects 201 characters (also in subtasks)', async () => {
    const ok = await request(app)
      .post('/api/tasks')
      .send({ title: 'a'.repeat(200), skillIds: [data.skills.frontend.id] });
    expect(ok.status).toBe(201);

    const res = await request(app)
      .post('/api/tasks')
      .send({ title: 'Parent', skillIds: [data.skills.frontend.id], subtasks: [{ title: 'a'.repeat(201) }] });
    expect(res.status).toBe(400);
    expect(res.body.error[0].path).toEqual(['subtasks', 0, 'title']);
    expect(res.body.error[0].message).toBe('Title must be at most 200 characters');
  });
});

// ─── GET /api/tasks ───────────────────────────────────────────────────────────

describe('GET /api/tasks — read', () => {
  it('lists only top-level tasks, with subtasks nested inside', async () => {
    await createTask({
      title: 'Parent',
      skillIds: [data.skills.frontend.id],
      subtasks: [{ title: 'Child', skillIds: [data.skills.frontend.id] }],
    });

    const res = await request(app).get('/api/tasks');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);                // the child is NOT listed at top level
    expect(res.body[0].title).toBe('Parent');
    expect(res.body[0].subtasks[0].title).toBe('Child');
  });

  it('returns one task by id', async () => {
    const created = await createTask({ title: 'Find me', skillIds: [data.skills.frontend.id] });

    const res = await request(app).get(`/api/tasks/${created.id}`);

    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Find me');
  });

  it('returns 404 for a task that does not exist', async () => {
    const res = await request(app).get(`/api/tasks/${MISSING_ID}`);
    expect(res.status).toBe(404);
  });
});

// ─── Nesting depth: subtasks at ANY depth ─────────────────────────────────────
// The create form allows unlimited nesting, so every response that returns a
// tree must include every level — with each level's skills and developer.

describe('subtask trees of any depth', () => {
  const DEPTH = 6;

  // Builds { title: 'Level 1', subtasks: [{ title: 'Level 2', subtasks: [ … ] }] } — DEPTH levels
  function deepTree(skillId: number, level = 1): object {
    return {
      title: `Level ${level}`,
      skillIds: [skillId],
      subtasks: level < DEPTH ? [deepTree(skillId, level + 1)] : [],
    };
  }

  // Follows the first subtask down `levels - 1` times and returns that node
  type Node = { title: string; subtasks?: Node[]; taskSkills?: { skill: { name: string } }[] };
  function goDown(node: Node, levels: number): Node {
    let current = node;
    for (let i = 1; i < levels; i++) {
      expect(current.subtasks, `${current.title} should include its subtasks`).toBeDefined();
      current = current.subtasks![0];
    }
    return current;
  }

  it(`POST /api/tasks returns all ${DEPTH} levels, deepest with its skills`, async () => {
    const created = await createTask(deepTree(data.skills.backend.id));

    const deepest = goDown(created, DEPTH);
    expect(deepest.title).toBe(`Level ${DEPTH}`);
    expect(skillNames(deepest as ApiTask)).toEqual(['Backend']);
  });

  it(`GET /api/tasks returns all ${DEPTH} levels`, async () => {
    await createTask(deepTree(data.skills.backend.id));

    const res = await request(app).get('/api/tasks');

    expect(res.body).toHaveLength(1); // still only the top-level task at the top
    const deepest = goDown(res.body[0], DEPTH);
    expect(deepest.title).toBe(`Level ${DEPTH}`);
    expect(skillNames(deepest as ApiTask)).toEqual(['Backend']);
  });

  it('GET /api/tasks/:id of a middle task returns its own subtree', async () => {
    const created = await createTask(deepTree(data.skills.backend.id));
    const level3 = goDown(created, 3) as Node & { id: number };

    const res = await request(app).get(`/api/tasks/${level3.id}`);

    expect(res.body.title).toBe('Level 3');
    expect(goDown(res.body, DEPTH - 2).title).toBe(`Level ${DEPTH}`); // levels 3 → 6
  });

  it('PUT /assign and /status responses also include every level', async () => {
    const created = await createTask(deepTree(data.skills.backend.id));

    const assign = await request(app)
      .put(`/api/tasks/${created.id}/assign`)
      .send({ developerId: data.developers.bob.id });
    expect(goDown(assign.body, DEPTH).title).toBe(`Level ${DEPTH}`);

    const status = await request(app)
      .put(`/api/tasks/${created.id}/status`)
      .send({ status: 'In-progress' });
    expect(goDown(status.body, DEPTH).title).toBe(`Level ${DEPTH}`);
  });

  it('lists subtasks in the order they were created', async () => {
    const created = await createTask({
      title: 'Parent',
      skillIds: [data.skills.frontend.id],
      subtasks: ['First', 'Second', 'Third'].map((title) => ({
        title,
        skillIds: [data.skills.frontend.id],
      })),
    });

    const res = await request(app).get(`/api/tasks/${created.id}`);
    expect(res.body.subtasks.map((s: { title: string }) => s.title)).toEqual(['First', 'Second', 'Third']);
  });
});

// ─── PUT /api/tasks/:id/assign ────────────────────────────────────────────────

describe('PUT /api/tasks/:id/assign — skill-match rule', () => {
  // Found in the backend walkthrough: an unknown developer got the misleading
  // 400 "does not have all the skills" instead of 404.
  it('returns 404 for a developer that does not exist, and changes nothing', async () => {
    const task = await createTask({ title: 'Homepage', skillIds: [data.skills.frontend.id] });

    const res = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: MISSING_ID });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Developer not found');
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).developerId).toBeNull();
  });

  it('assigns a developer who has the required skill', async () => {
    const task = await createTask({ title: 'Homepage', skillIds: [data.skills.frontend.id] });

    const res = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.alice.id });

    expect(res.status).toBe(200);
    expect(res.body.developer.name).toBe('Alice');
  });

  it('rejects a developer who lacks the required skill', async () => {
    const task = await createTask({ title: 'Homepage', skillIds: [data.skills.frontend.id] });

    const res = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.bob.id }); // Bob = Backend only

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/does not have all the skills/);

    // And the task really is still unassigned in the database
    const saved = await prisma.task.findUnique({ where: { id: task.id } });
    expect(saved?.developerId).toBeNull();
  });

  it('requires ALL skills: only Carol can take a Frontend + Backend task', async () => {
    const task = await createTask({
      title: 'Profile feature',
      skillIds: [data.skills.frontend.id, data.skills.backend.id],
    });

    const alice = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.alice.id }); // Frontend only
    expect(alice.status).toBe(400);

    const carol = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.carol.id }); // Frontend + Backend
    expect(carol.status).toBe(200);
    expect(carol.body.developer.name).toBe('Carol');
  });

  it('unassigns with developerId: null', async () => {
    const task = await createTask({ title: 'Homepage', skillIds: [data.skills.frontend.id] });
    await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.alice.id });

    const res = await request(app).put(`/api/tasks/${task.id}/assign`).send({ developerId: null });

    expect(res.status).toBe(200);
    expect(res.body.developer).toBeNull();
  });

  it('rejects an invalid developerId with 400', async () => {
    const task = await createTask({ title: 'Homepage', skillIds: [data.skills.frontend.id] });

    const res = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: 'alice' }); // must be a number or null

    expect(res.status).toBe(400);
  });

  it('returns 404 when assigning to a task that does not exist', async () => {
    const res = await request(app)
      .put(`/api/tasks/${MISSING_ID}/assign`)
      .send({ developerId: data.developers.alice.id });
    expect(res.status).toBe(404);
  });

  it('returns 404 when unassigning a task that does not exist', async () => {
    const res = await request(app)
      .put(`/api/tasks/${MISSING_ID}/assign`)
      .send({ developerId: null });
    expect(res.status).toBe(404);
  });
});

// ─── Issue C: assigning before the skills are known ──────────────────────────
// A task created without skills has NO task_skills rows until the background LLM
// job finishes ('identifying'), or ever, if the job failed ('failed').
// The skill-match rule cannot be checked against unknown skills, so assigning
// must be refused until skillsStatus is 'ready'.

describe('PUT /api/tasks/:id/assign — while skills are not ready (issue C)', () => {
  // Replace the LLM with one that does NOT answer until the test says so.
  // That freezes the task in 'identifying' for as long as we need — no race.
  function pauseLLM() {
    let release!: (skills: string[]) => void;      // filled in when the LLM is called
    const spy = vi.spyOn(llmProvider, 'inferSkills').mockImplementation(
      () => new Promise<string[]>((resolve) => { release = resolve; }),
    );
    return {
      // Wait until the background job has actually called the LLM
      called: () => vi.waitFor(() => expect(spy).toHaveBeenCalled()),
      // Let the LLM answer with these skills
      answer: (skills: string[]) => release(skills),
    };
  }

  it('refuses to assign while skills are still being identified (409)', async () => {
    const llm = pauseLLM();
    const task = await createTask({ title: 'Build a responsive homepage' });
    await llm.called(); // the job is now waiting on the LLM → task is 'identifying'

    // This is the bug: Bob (Backend only) used to be accepted here
    const res = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.bob.id });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/still being identified/);
    const saved = await prisma.task.findUnique({ where: { id: task.id } });
    expect(saved?.developerId).toBeNull();

    // Let the LLM answer — afterwards the normal skill rule applies
    llm.answer(['Frontend']);
    await waitForSkillInference();

    const bob = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.bob.id });
    expect(bob.status).toBe(400); // Bob lacks Frontend

    const alice = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.alice.id });
    expect(alice.status).toBe(200);
  });

  it('still allows unassigning while skills are being identified', async () => {
    const llm = pauseLLM();
    const task = await createTask({ title: 'Build a responsive homepage' });
    await llm.called();

    const res = await request(app).put(`/api/tasks/${task.id}/assign`).send({ developerId: null });

    expect(res.status).toBe(200); // removing a developer can never break the skill rule
    llm.answer(['Frontend']);
  });

  it('refuses to assign when skill identification failed (409)', async () => {
    // Make the LLM throw on every attempt, like Gemini being down
    breakLLM();

    const task = await createTask({ title: 'Build a responsive homepage' });
    await waitForSkillInference();

    const saved = await prisma.task.findUnique({ where: { id: task.id } });
    expect(saved?.skillsStatus).toBe('failed');
    expect(console.error).toHaveBeenCalled(); // the final failure was logged

    const res = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.carol.id }); // even Carol (both skills)

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/skill identification failed/);
    expect(res.body.error).toMatch(/PUT \/api\/tasks\/:id\/skills/); // tells the user what to do
  });
});

// ─── LLM retries (3 attempts) ─────────────────────────────────────────────────

describe('skill inference — retries', () => {
  it('retries a failed LLM call and succeeds on the 3rd attempt', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // mock…Once = only for the NEXT call; they are used up in order
    const spy = vi
      .spyOn(llmProvider, 'inferSkills')
      .mockRejectedValueOnce(new Error('503 high demand'))   // attempt 1 fails
      .mockRejectedValueOnce(new Error('503 high demand'))   // attempt 2 fails
      .mockResolvedValueOnce(['Frontend']);                  // attempt 3 succeeds

    const task = await createTask({ title: 'Anything' });
    await waitForSkillInference();

    expect(spy).toHaveBeenCalledTimes(3);
    const res = await request(app).get(`/api/tasks/${task.id}`);
    expect(res.body.skillsStatus).toBe('ready');
    expect(skillNames(res.body)).toEqual(['Frontend']);
  });

  it('gives up after 3 attempts and marks the task as failed', async () => {
    const spy = breakLLM();

    const task = await createTask({ title: 'Anything' });
    await waitForSkillInference();

    expect(spy).toHaveBeenCalledTimes(3); // exactly 3 — not 1, not 4
    const res = await request(app).get(`/api/tasks/${task.id}`);
    expect(res.body.skillsStatus).toBe('failed');
    expect(res.body.taskSkills).toEqual([]);
  });

  it('treats an answer with no valid skills as a failure (retried, then failed)', async () => {
    // e.g. Gemini answered with a made-up skill that our safety filter removed
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const spy = vi.spyOn(llmProvider, 'inferSkills').mockResolvedValue([]);

    const task = await createTask({ title: 'Anything' });
    await waitForSkillInference();

    expect(spy).toHaveBeenCalledTimes(3);
    // NOT 'ready' with zero skills — that would let anyone be assigned (issue C again)
    const res = await request(app).get(`/api/tasks/${task.id}`);
    expect(res.body.skillsStatus).toBe('failed');
  });
});

// ─── Restart recovery ─────────────────────────────────────────────────────────
// Found in the backend walkthrough: the LLM job lives only in the Node process.
// If the server stops mid-job (restart, crash, deploy), the task stays
// 'identifying' forever: assign → 409, PUT /skills → 409, the UI polls forever.
// Fix: on start-up (src/index.ts) resumePendingInference() starts the job again
// for every task still 'identifying'.
describe('skill inference — resumed after a restart', () => {
  // Simulates "the server stopped mid-job": a task saved as 'identifying' with
  // NO background job running for it (created straight in the DB, not via the API).
  const createStuckTask = (title: string, parentId?: number) =>
    prisma.task.create({ data: { title, skillsStatus: 'identifying', parentId } });

  it('identifies the skills of every task left identifying, at any depth', async () => {
    const stuck = await createStuckTask('Build the login page');
    const stuckChild = await createStuckTask('Create the users API endpoint', stuck.id);

    const resumed = await resumePendingInference();
    await waitForSkillInference();

    expect(resumed).toBe(2);
    for (const [id, expected] of [[stuck.id, ['Frontend']], [stuckChild.id, ['Backend']]] as const) {
      const res = await request(app).get(`/api/tasks/${id}`);
      expect(res.body.skillsStatus).toBe('ready');
      expect(skillNames(res.body)).toEqual(expected);
    }
  });

  it('leaves ready and failed tasks alone', async () => {
    const spy = vi.spyOn(llmProvider, 'inferSkills');
    await prisma.task.create({ data: { title: 'Ready one' } }); // default 'ready'
    await prisma.task.create({ data: { title: 'Failed one', skillsStatus: 'failed' } });

    expect(await resumePendingInference()).toBe(0);
    expect(spy).not.toHaveBeenCalled();
  });

  it('marks a resumed task as failed if the LLM keeps failing', async () => {
    breakLLM();
    const stuck = await createStuckTask('Anything');

    await resumePendingInference();
    await waitForSkillInference();

    const res = await request(app).get(`/api/tasks/${stuck.id}`);
    expect(res.body.skillsStatus).toBe('failed'); // no longer a dead end: PUT /skills now works
  });
});

// ─── PUT /api/tasks/:id/skills — user sets skills after LLM failure ───────────

describe('PUT /api/tasks/:id/skills — manual skills after failure', () => {
  // Create a task whose skill inference has failed all 3 attempts
  async function createFailedTask() {
    breakLLM();
    const task = await createTask({ title: 'Anything' });
    await waitForSkillInference();
    return task;
  }

  it('sets the skills of a failed task and marks it ready', async () => {
    const task = await createFailedTask();

    const res = await request(app)
      .put(`/api/tasks/${task.id}/skills`)
      .send({ skillIds: [data.skills.frontend.id] });

    expect(res.status).toBe(200);
    expect(res.body.skillsStatus).toBe('ready');
    expect(skillNames(res.body)).toEqual(['Frontend']);
  });

  it('after setting skills, the normal skill-match rule applies', async () => {
    const task = await createFailedTask();
    await request(app)
      .put(`/api/tasks/${task.id}/skills`)
      .send({ skillIds: [data.skills.frontend.id] });

    const bob = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.bob.id });
    expect(bob.status).toBe(400);

    const alice = await request(app)
      .put(`/api/tasks/${task.id}/assign`)
      .send({ developerId: data.developers.alice.id });
    expect(alice.status).toBe(200);
  });

  it('ignores duplicate skill ids', async () => {
    const task = await createFailedTask();

    const res = await request(app)
      .put(`/api/tasks/${task.id}/skills`)
      .send({ skillIds: [data.skills.backend.id, data.skills.backend.id] });

    expect(res.status).toBe(200);
    expect(skillNames(res.body)).toEqual(['Backend']);
  });

  it('rejects an empty skill list with 400', async () => {
    // Zero skills would mean "anyone can be assigned" — the hole from issue C
    const task = await createFailedTask();

    const res = await request(app).put(`/api/tasks/${task.id}/skills`).send({ skillIds: [] });

    expect(res.status).toBe(400);
  });

  it('rejects a skill id that does not exist with 400 (no internal details leaked)', async () => {
    const task = await createFailedTask();

    const res = await request(app).put(`/api/tasks/${task.id}/skills`).send({ skillIds: [999] });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Unknown skill id/);
    expect(res.body.error).not.toMatch(/prisma|\.ts/i); // no Prisma message or file paths
  });

  it('refuses to change skills while the LLM is still identifying them (409)', async () => {
    let release!: (skills: string[]) => void;
    const spy = vi.spyOn(llmProvider, 'inferSkills').mockImplementation(
      () => new Promise<string[]>((resolve) => { release = resolve; }),
    );
    const task = await createTask({ title: 'Anything' });
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());

    const res = await request(app)
      .put(`/api/tasks/${task.id}/skills`)
      .send({ skillIds: [data.skills.frontend.id] });

    expect(res.status).toBe(409);
    release(['Frontend']);
  });

  it('refuses to change skills of a task whose skills are already set (409)', async () => {
    // A ready task may already have a developer; changing its skills could break the rule
    const task = await createTask({ title: 'Homepage', skillIds: [data.skills.frontend.id] });

    const res = await request(app)
      .put(`/api/tasks/${task.id}/skills`)
      .send({ skillIds: [data.skills.backend.id] });

    expect(res.status).toBe(409);
  });

  it('returns 404 for a task that does not exist', async () => {
    const res = await request(app)
      .put(`/api/tasks/${MISSING_ID}/skills`)
      .send({ skillIds: [data.skills.frontend.id] });
    expect(res.status).toBe(404);
    // Check OUR message too: Express's built-in "no such route" 404 has no JSON body,
    // so without this line the test would pass even if the endpoint did not exist.
    expect(res.body.error).toBe('Task not found');
  });
});

// ─── Issues A & B: bad input must give a clean 4xx, never internal details ────

// No response may ever contain Prisma's error text or our source file paths
function expectNoInternals(body: unknown) {
  const text = JSON.stringify(body);
  expect(text).not.toMatch(/prisma|invocation|\.ts\b|\/Users\//i);
}

describe('input validation and error handling (issues A & B)', () => {
  // ── A: skill ids on create ──
  it('rejects an unknown skill id on create with 400 and a clear message', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'Task', skillIds: [999] });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Unknown skill id(s): 999');
    expectNoInternals(res.body);
    expect(await prisma.task.count()).toBe(0);
  });

  it('creates NOTHING when a subtask has an unknown skill id (no half-saved tree)', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .send({
        title: 'Parent',
        skillIds: [data.skills.frontend.id],
        subtasks: [{ title: 'Child', skillIds: [999] }],
      });

    expect(res.status).toBe(400);
    // Before the fix the Parent row was already saved when the Child failed
    expect(await prisma.task.count()).toBe(0);
  });

  it('ignores duplicate skill ids on create', async () => {
    const task = await createTask({
      title: 'Task',
      skillIds: [data.skills.frontend.id, data.skills.frontend.id],
    });
    expect(skillNames(task)).toEqual(['Frontend']);
  });

  // ── B: the :id in the URL ──
  // Every task route with an :id, and a valid body for each
  const idRoutes = [
    ['GET', '', undefined],
    ['PUT', '/assign', { developerId: null }],
    ['PUT', '/status', { status: 'To-do' }],
    ['PUT', '/skills', { skillIds: [1] }],
  ] as const;

  // it.each with two lists = every combination: 4 routes × 4 bad ids = 16 tests
  const badIds = ['abc', '1.5', '0', '-1'];

  for (const [method, suffix, body] of idRoutes) {
    it.each(badIds)(`${method} /api/tasks/%s${suffix} → 400 "Invalid task id"`, async (badId) => {
      const url = `/api/tasks/${badId}${suffix}`;
      const res = method === 'GET'
        ? await request(app).get(url)
        : await request(app).put(url).send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Invalid task id/);
      expectNoInternals(res.body);
    });
  }

  // ── B (related): a body that is not valid JSON ──
  it('rejects a malformed JSON body with a clean 400 JSON error (no stack trace)', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Content-Type', 'application/json')
      .send('{"title": broken');

    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toMatch(/application\/json/); // not an HTML error page
    expect(res.body.error).toBe('Request body is not valid JSON');
  });

  // ── Root cause: unexpected errors ──
  it('turns an unexpected error into a generic 500 and logs the details on the server', async () => {
    // Simulate something we did not plan for, e.g. the database going away
    vi.spyOn(prisma.task, 'findMany').mockRejectedValue(
      new Error('connection refused at /Users/secret/server/path.ts'),
    );
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app).get('/api/tasks');

    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal server error');
    expectNoInternals(res.body);
    expect(log).toHaveBeenCalled(); // the real error is in the server log, not the response
  });
});

// ─── PUT /api/tasks/:id/status ────────────────────────────────────────────────

describe('PUT /api/tasks/:id/status — status and the Done rule', () => {
  it('moves a task through To-do → In-progress → Done', async () => {
    const task = await createTask({ title: 'Simple task', skillIds: [data.skills.frontend.id] });

    for (const status of ['In-progress', 'Done', 'To-do']) {
      const res = await request(app).put(`/api/tasks/${task.id}/status`).send({ status });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe(status);
    }
  });

  it('rejects an unknown status with 400', async () => {
    const task = await createTask({ title: 'Simple task', skillIds: [data.skills.frontend.id] });

    const res = await request(app).put(`/api/tasks/${task.id}/status`).send({ status: 'Finished' });

    expect(res.status).toBe(400);
  });

  it('blocks Done while a subtask is not Done (brief 4.2)', async () => {
    const task = await createTask({
      title: 'Parent',
      skillIds: [data.skills.frontend.id],
      subtasks: [{ title: 'Child', skillIds: [data.skills.frontend.id] }],
    });

    const res = await request(app).put(`/api/tasks/${task.id}/status`).send({ status: 'Done' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/subtasks are not yet Done/);
  });

  it('allows Done once every subtask is Done', async () => {
    const task = await createTask({
      title: 'Parent',
      skillIds: [data.skills.frontend.id],
      subtasks: [{ title: 'Child', skillIds: [data.skills.frontend.id] }],
    });
    await request(app).put(`/api/tasks/${task.subtasks[0].id}/status`).send({ status: 'Done' });

    const res = await request(app).put(`/api/tasks/${task.id}/status`).send({ status: 'Done' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('Done');
  });

  it('checks ALL levels: an unfinished grandchild blocks the top task', async () => {
    // Parent → Child → Grandchild. Child is Done but Grandchild is not.
    const task = await createTask({
      title: 'Parent',
      skillIds: [data.skills.backend.id],
      subtasks: [
        {
          title: 'Child',
          skillIds: [data.skills.backend.id],
          subtasks: [{ title: 'Grandchild', skillIds: [data.skills.backend.id] }],
        },
      ],
    });
    const child = task.subtasks[0];
    // Force Child to Done directly in the DB (the API would correctly refuse,
    // because Grandchild is not Done). This sets up the "inconsistent" tree
    // that only a recursive check can catch.
    await prisma.task.update({ where: { id: child.id }, data: { status: 'Done' } });

    const res = await request(app).put(`/api/tasks/${task.id}/status`).send({ status: 'Done' });

    expect(res.status).toBe(400);
  });

  it('counts In-progress subtasks as not Done', async () => {
    const task = await createTask({
      title: 'Parent',
      skillIds: [data.skills.frontend.id],
      subtasks: [{ title: 'Child', skillIds: [data.skills.frontend.id] }],
    });
    await request(app)
      .put(`/api/tasks/${task.subtasks[0].id}/status`)
      .send({ status: 'In-progress' });

    const res = await request(app).put(`/api/tasks/${task.id}/status`).send({ status: 'Done' });

    expect(res.status).toBe(400);
  });

  it('returns 404 for a task that does not exist', async () => {
    const res = await request(app)
      .put(`/api/tasks/${MISSING_ID}/status`)
      .send({ status: 'In-progress' });
    expect(res.status).toBe(404);
  });
});

// ─── Reopening a subtask (Done rule, option A) ────────────────────────────────
// Found in the backend walkthrough: child Done → parent Done → child back to
// To-do left the parent Done with an unfinished subtask. Decision (user, option A):
// reopening a task moves every Done ANCESTOR back to In-progress, in the same
// transaction, so "Done only when all subtasks are Done" always holds.
describe('PUT /api/tasks/:id/status — reopening a subtask reopens its Done ancestors', () => {
  // Parent → Child → Grandchild (+ a Sibling of Child), all marked Done bottom-up
  async function createDoneTree() {
    const fe = [data.skills.frontend.id];
    const task = await createTask({
      title: 'Parent',
      skillIds: fe,
      subtasks: [
        { title: 'Child', skillIds: fe, subtasks: [{ title: 'Grandchild', skillIds: fe }] },
        { title: 'Sibling', skillIds: fe },
      ],
    });
    const child = task.subtasks[0];
    const ids = {
      parent: task.id,
      child: child.id,
      grandchild: child.subtasks[0].id,
      sibling: task.subtasks[1].id,
    };
    for (const id of [ids.grandchild, ids.child, ids.sibling, ids.parent]) {
      const res = await request(app).put(`/api/tasks/${id}/status`).send({ status: 'Done' });
      expect(res.status).toBe(200);
    }
    return ids;
  }

  const statusOf = async (id: number) =>
    (await prisma.task.findUniqueOrThrow({ where: { id } })).status;

  it('moves every Done ancestor to In-progress when a deep subtask goes back to To-do', async () => {
    const ids = await createDoneTree();

    const res = await request(app).put(`/api/tasks/${ids.grandchild}/status`).send({ status: 'To-do' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('To-do');
    expect(await statusOf(ids.child)).toBe('In-progress');
    expect(await statusOf(ids.parent)).toBe('In-progress');
    expect(await statusOf(ids.sibling)).toBe('Done'); // not an ancestor → untouched
  });

  it('does the same when a subtask goes back to In-progress', async () => {
    const ids = await createDoneTree();

    await request(app).put(`/api/tasks/${ids.child}/status`).send({ status: 'In-progress' });

    expect(await statusOf(ids.parent)).toBe('In-progress');
    expect(await statusOf(ids.grandchild)).toBe('Done'); // descendants are never changed
  });

  it('leaves ancestors that are not Done unchanged', async () => {
    const fe = [data.skills.frontend.id];
    const task = await createTask({ title: 'Parent', skillIds: fe, subtasks: [{ title: 'Child', skillIds: fe }] });
    await request(app).put(`/api/tasks/${task.subtasks[0].id}/status`).send({ status: 'Done' });
    // Parent stays To-do; reopening the child must not turn it into In-progress
    await request(app).put(`/api/tasks/${task.subtasks[0].id}/status`).send({ status: 'To-do' });

    expect(await statusOf(task.id)).toBe('To-do');
  });

  it('changes nothing else when a task is set to Done again', async () => {
    const ids = await createDoneTree();

    await request(app).put(`/api/tasks/${ids.grandchild}/status`).send({ status: 'Done' });

    for (const id of Object.values(ids)) expect(await statusOf(id)).toBe('Done');
  });
});
