import type { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import { llmProvider } from './llm';
import { AppError } from '../errors';
import { withRetry } from '../lib/retry';

// ─── Types ────────────────────────────────────────────────────────────────────

// The shape of data accepted when creating a task.
// Exported so the controller's Zod schema can reference it.
export interface CreateTaskInput {
  title: string;
  skillIds?: number[];
  subtasks?: CreateTaskInput[]; // recursive — a task can have subtasks
}

// ─── Loading task trees (any depth) ───────────────────────────────────────────
// A task can have subtasks, which can have subtasks, to ANY depth.
// Prisma's `include` can only nest a FIXED number of levels, so instead we:
//   1. load the rows we need FLAT (one query), each with its own skills + developer
//   2. link them into a tree in JavaScript using parentId
// This returns every level, whatever the depth, with a FIXED number of queries
// (Prisma runs one query per included relation — measured: 4 for the whole list,
// ~3–5 for one task) no matter how many tasks there are or how deep the tree goes.

// What we load for EACH task row (no nested subtasks — the tree is built in code)
const taskRowInclude = {
  taskSkills: { include: { skill: true } },
  developer:  true,
} as const;

// A row as loaded above (Prisma generates this type from the include)
type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskRowInclude }>;

// A row plus its children — the shape the API returns
export type TaskNode = TaskRow & { subtasks: TaskNode[] };

// Same order everywhere: oldest first; id breaks ties (rows created in the same millisecond)
const taskOrder = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

// Links flat rows into trees. Returns a Map id → node, so callers can pick any node.
// Rows must already be sorted (taskOrder), so children keep their creation order.
function buildTree(rows: TaskRow[]): Map<number, TaskNode> {
  // Pass 1: one node per row, each with an empty subtasks list
  const nodes = new Map<number, TaskNode>();
  for (const row of rows) nodes.set(row.id, { ...row, subtasks: [] });

  // Pass 2: put every node into its parent's subtasks list (if the parent was loaded)
  for (const node of nodes.values()) {
    if (node.parentId !== null) nodes.get(node.parentId)?.subtasks.push(node);
  }
  return nodes;
}

// Ids of a task and ALL its descendants, via a recursive CTE (one query, any depth)
async function subtreeIds(rootId: number): Promise<number[]> {
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    WITH RECURSIVE subtree AS (
      SELECT id FROM tasks WHERE id = ${rootId}          -- start: the task itself
      UNION ALL
      SELECT t.id FROM tasks t                            -- then: children of anything found so far
      INNER JOIN subtree s ON t.parent_id = s.id
    )
    SELECT id FROM subtree
  `;
  return rows.map((r) => r.id);
}

// One task with its full subtree, or null if it does not exist
async function loadTaskTree(id: number): Promise<TaskNode | null> {
  const ids = await subtreeIds(id);
  if (ids.length === 0) return null;

  const rows = await prisma.task.findMany({
    where:   { id: { in: ids } },
    include: taskRowInclude,
    orderBy: taskOrder,
  });
  return buildTree(rows).get(id) ?? null;
}

// ─── Background LLM skill inference ──────────────────────────────────────────

// How many times to ask the LLM before giving up (1 try + 2 retries).
const LLM_MAX_ATTEMPTS = 3;

// Wait 1s between attempts (try → 1s → try → 1s → try).
// Read from the environment so tests can set it to 0 (see vitest.config.ts).
// `??` → use 1000 if the variable is not set.
const LLM_RETRY_DELAY_MS = Number(process.env.LLM_RETRY_DELAY_MS ?? 1000);

// Calls the LLM to infer skills for a task, then saves them to the DB.
// Runs in the background — the HTTP response is already sent before this starts.
// Never throws — if anything fails, we set skillsStatus = 'failed' and move on.
function inferSkillsInBackground(taskId: number, title: string): void {
  // setImmediate schedules the job for the next turn of Node's event loop and
  // returns at once. Nobody awaits the job, so the request does NOT wait for the
  // LLM: the controller sends its response while the job runs (the job may start
  // before or after the response is written — it does not matter which).
  setImmediate(async () => {
    try {
      // Fetch all available skills from DB (e.g. ["Frontend", "Backend"])
      const allSkills = await prisma.skill.findMany({
        select: { id: true, name: true },
      });

      // Ask the LLM which skills this task needs — up to LLM_MAX_ATTEMPTS times.
      // Everything inside the arrow function is ONE attempt; if it throws, withRetry
      // waits and runs it again.
      const matchedSkills = await withRetry(
        async () => {
          const inferredNames = await llmProvider.inferSkills(
            title,
            allSkills.map((s) => s.name),
          );

          // Match the returned names back to their DB IDs
          const matched = allSkills.filter((s) => inferredNames.includes(s.name));

          // An answer with no valid skills counts as a failed attempt.
          // Otherwise the task would become 'ready' with ZERO skills, and the
          // skill-match rule would accept any developer (issue C again).
          if (matched.length === 0) {
            throw new Error(`LLM returned no valid skills (got ${JSON.stringify(inferredNames)})`);
          }
          return matched;
        },
        {
          attempts: LLM_MAX_ATTEMPTS,
          delayMs:  LLM_RETRY_DELAY_MS,
          onRetry: (err, attempt) =>
            console.warn(
              `[LLM] Attempt ${attempt}/${LLM_MAX_ATTEMPTS} failed for task ${taskId}, retrying:`,
              err instanceof Error ? err.message : err,
            ),
        },
      );

      // Save inferred skills and mark task as ready — all in one transaction
      // A transaction means: either ALL of these succeed, or NONE do.
      // We don't want skills saved but status still showing 'identifying'.
      await prisma.$transaction([
        prisma.taskSkill.deleteMany({ where: { taskId } }),
        ...matchedSkills.map((s) =>
          prisma.taskSkill.create({ data: { taskId, skillId: s.id } }),
        ),
        prisma.task.update({
          where: { id: taskId },
          data:  { skillsStatus: 'ready' },
        }),
      ]);
    } catch (err) {
      // All attempts failed. The user must now set the skills manually
      // (PUT /api/tasks/:id/skills → setTaskSkills below).
      console.error(
        `[LLM] All ${LLM_MAX_ATTEMPTS} attempts failed for task ${taskId}:`,
        err instanceof Error ? err.message : err,
      );
      // Update status to 'failed' so the UI stops polling and asks the user for skills
      await prisma.task
        .update({ where: { id: taskId }, data: { skillsStatus: 'failed' } })
        // If even this update fails (e.g. the database is down), log it: the task stays
        // 'identifying' until the next start, when resumePendingInference retries it.
        .catch((updateErr) =>
          console.error(`[LLM] Could not mark task ${taskId} as failed:`, updateErr),
        );
    }
  });
}

// ─── Restart recovery ────────────────────────────────────────────────────────
// The background job above lives only in this Node process's memory. If the
// process stops while a job runs (restart, crash, deploy), the task would stay
// 'identifying' forever — no assign (409), no manual skills (409), and the UI
// would poll forever. Called once at start-up (src/index.ts): starts the job
// again for every task still 'identifying'. It is safe to re-run a job: it
// replaces the task's skills and ends in 'ready' or 'failed' like the first time.
// Returns how many tasks were resumed (for the start-up log and the tests).
export async function resumePendingInference(): Promise<number> {
  const pending = await prisma.task.findMany({
    where:   { skillsStatus: 'identifying' },
    select:  { id: true, title: true },
    orderBy: taskOrder,
  });
  for (const task of pending) inferSkillsInBackground(task.id, task.title);
  return pending.length;
}

// ─── Recursive CTE: check all descendants ────────────────────────────────────

// Returns true if every descendant of this task has status 'Done'.
// Uses a recursive CTE to traverse the full subtask tree in one DB query.
async function allDescendantsDone(taskId: number): Promise<boolean> {
  const result = await prisma.$queryRaw<{ count: bigint }[]>`
    WITH RECURSIVE subtree AS (
      -- Anchor: start with direct children of this task
      SELECT id, status FROM tasks WHERE parent_id = ${taskId}

      UNION ALL

      -- Recursive: find children of children, and so on
      SELECT t.id, t.status
      FROM   tasks t
      INNER JOIN subtree s ON t.parent_id = s.id
    )
    -- Count descendants that are NOT Done
    SELECT COUNT(*)::bigint AS count FROM subtree WHERE status != 'Done'
  `;

  // BigInt comparison — Prisma returns raw SQL results as BigInt
  return result[0].count === 0n;
}

// ─── Skill id check (shared) ──────────────────────────────────────────────────

// Throws AppError(400) if any id is not a real skill. Used before inserting
// task_skills rows — otherwise the insert fails with a raw foreign-key error
// whose message contains internal details.
async function assertSkillsExist(skillIds: number[]): Promise<void> {
  // Remove duplicates: [2, 2] → [2]. A Set only keeps unique values;
  // [...set] turns it back into an array.
  const uniqueIds = [...new Set(skillIds)];
  if (uniqueIds.length === 0) return;

  const found = await prisma.skill.findMany({
    where:  { id: { in: uniqueIds } }, // SQL: WHERE id IN (…)
    select: { id: true },
  });
  const foundIds = found.map((s) => s.id);
  const unknownIds = uniqueIds.filter((id) => !foundIds.includes(id));
  if (unknownIds.length > 0) {
    throw new AppError(400, `Unknown skill id(s): ${unknownIds.join(', ')}`);
  }
}

// Collects the skill ids of a task AND all its subtasks, at every level.
// flatMap = map each subtask to its list of ids, then join the lists into one.
function collectSkillIds(input: CreateTaskInput): number[] {
  return [
    ...(input.skillIds ?? []),
    ...(input.subtasks ?? []).flatMap(collectSkillIds),
  ];
}

// ─── Service functions ────────────────────────────────────────────────────────

// Creates a task and all its subtasks (any depth) — all or nothing.
// Returns the ID of the root task created.
export async function createTaskTree(input: CreateTaskInput): Promise<number> {
  // 1. Check every skill id in the WHOLE tree before creating anything,
  //    so a bad id in a deep subtask gives a clean 400 and saves nothing.
  await assertSkillsExist(collectSkillIds(input));

  // 2. Create every task inside ONE transaction. If anything fails half-way
  //    (any error, even the database dropping), Postgres rolls back ALL inserts —
  //    no half-saved tree.
  //    prisma.$transaction(async (tx) => …) is an "interactive" transaction:
  //    every query made through `tx` belongs to it; it commits when the function
  //    returns, and rolls back if the function throws.
  const needsInference: { id: number; title: string }[] = [];
  const rootId = await prisma.$transaction((tx) =>
    createTaskNode(tx, input, undefined, needsInference),
  );

  // 3. Start the LLM jobs only AFTER the commit. Started earlier, a job could
  //    run before the rows are visible to other connections (or for rows that
  //    were then rolled back).
  for (const task of needsInference) {
    inferSkillsInBackground(task.id, task.title);
  }

  return rootId;
}

// Creates ONE task through the transaction client `tx`, then its subtasks (recursively).
// Tasks created without skills are added to `needsInference` for step 3 above.
async function createTaskNode(
  tx: Prisma.TransactionClient,
  input: CreateTaskInput,
  parentId: number | undefined,
  needsInference: { id: number; title: string }[],
): Promise<number> {
  // Remove duplicate ids — duplicates would break the task_skills primary key (task_id, skill_id)
  const skillIds = [...new Set(input.skillIds ?? [])];

  // If no skills provided, we will infer them via LLM after the transaction commits
  const needsLLM = skillIds.length === 0;

  const task = await tx.task.create({
    data: {
      title:        input.title,
      parentId:     parentId,
      skillsStatus: needsLLM ? 'identifying' : 'ready',
      // If skills were provided, create the task_skills rows at the same time
      taskSkills:   needsLLM
        ? undefined
        : { create: skillIds.map((skillId) => ({ skillId })) },
    },
  });

  if (needsLLM) needsInference.push({ id: task.id, title: input.title });

  // Recursively create each subtask, passing this task's ID as the parentId
  for (const subtask of input.subtasks ?? []) {
    await createTaskNode(tx, subtask, task.id, needsInference);
  }

  return task.id;
}

// Fetches one task by ID with all related data (skills, developer, subtasks at any depth).
export async function getTask(id: number) {
  return loadTaskTree(id);
}

// Fetches all top-level tasks (parentId = null), each with its subtasks nested at any depth.
export async function listRootTasks(): Promise<TaskNode[]> {
  // Load EVERY task flat (one findMany), link them into trees,
  // then keep only the top-level ones — their subtasks are already attached.
  const rows = await prisma.task.findMany({ include: taskRowInclude, orderBy: taskOrder });
  return [...buildTree(rows).values()].filter((node) => node.parentId === null);
}

// Assigns or unassigns a developer to a task.
// Returns null if the task does not exist (the controller turns that into 404).
// Throws AppError(404) if the developer does not exist.
// Throws AppError(409) if the task's skills are not known yet (still identifying, or failed).
// Throws AppError(400) if the developer does not have all skills the task requires.
export async function assignDeveloper(
  taskId: number,
  developerId: number | null,
) {
  // Look the task up FIRST — for both assign and unassign.
  // (Previously this only happened when assigning, so unassigning a missing
  // task fell through to prisma.task.update(), which threw a raw Prisma error → 400.)
  const task = await prisma.task.findUnique({
    where:   { id: taskId },
    include: { taskSkills: true },
  });
  if (!task) return null;

  // Only run the skill-match check when assigning (not when unassigning)
  if (developerId !== null) {
    // The developer must exist. Without this, an unknown id has "no skills", so it
    // failed the skill check with a misleading 400 "does not have all the skills".
    // Loaded with their skill rows, which the check below needs.
    const developer = await prisma.developer.findUnique({
      where:   { id: developerId },
      include: { developerSkills: true },
    });
    if (!developer) throw new AppError(404, 'Developer not found');

    // The skill rule can only be checked once we KNOW the task's skills.
    // While the LLM is still working ('identifying') or after it failed ('failed'),
    // the task has no task_skills rows yet — the check below would see "no skills
    // required" and wrongly accept any developer. So refuse until 'ready'.
    // 409 Conflict = the request is valid, but the task's current state does not allow it.
    if (task.skillsStatus === 'identifying') {
      throw new AppError(
        409,
        'Cannot assign yet: the required skills for this task are still being identified. Try again in a moment.',
      );
    }
    if (task.skillsStatus === 'failed') {
      throw new AppError(
        409,
        'Cannot assign: skill identification failed for this task, so its required skills are unknown. Set them first with PUT /api/tasks/:id/skills.',
      );
    }

    if (task.taskSkills.length > 0) {
      // The skill ids the developer has
      const devSkillIds = developer.developerSkills.map((ds) => ds.skillId);

      // Check if any required skill is missing
      const missingSkills = task.taskSkills.filter(
        (ts) => !devSkillIds.includes(ts.skillId),
      );

      if (missingSkills.length > 0) {
        throw new AppError(
          400,
          'Developer does not have all the skills required by this task.',
        );
      }
    }
  }

  await prisma.task.update({
    where: { id: taskId },
    data:  { developerId },
  });
  // Return the updated task with its full subtree (any depth), like every other endpoint
  return getTask(taskId);
}

// Updates the status of a task.
// Returns null if the task does not exist (the controller turns that into 404).
// Throws if trying to mark Done when any descendant is not yet Done.
// Reopening a task (To-do / In-progress) moves every Done ANCESTOR back to
// In-progress, so "a task is Done only when all its subtasks are Done" always holds.
export async function updateStatus(taskId: number, status: string) {
  // Existence check first. findUnique returns null instead of throwing,
  // unlike prisma.task.update(), which throws an error containing internal
  // details (file paths, source lines) that must never reach the client.
  const exists = await prisma.task.findUnique({
    where:  { id: taskId },
    select: { id: true }, // we only need to know it exists — fetch just the id
  });
  if (!exists) return null;

  if (status === 'Done') {
    const canMarkDone = await allDescendantsDone(taskId);
    if (!canMarkDone) {
      throw new AppError(
        400,
        'Cannot mark task as Done: one or more subtasks are not yet Done.',
      );
    }
  }

  // Both changes in ONE transaction: never "child reopened but parent still Done".
  await prisma.$transaction(async (tx) => {
    await tx.task.update({
      where: { id: taskId },
      data:  { status },
    });
    if (status !== 'Done') await reopenDoneAncestors(tx, taskId);
  });
  // Return the updated task with its full subtree (any depth), like every other endpoint
  return getTask(taskId);
}

// Moves every Done ancestor of a task (parent, grandparent, … up to the top) back
// to In-progress. Called when a task is reopened: its ancestors cannot stay Done.
// The recursive CTE walks UP the tree (the opposite direction of subtreeIds):
//   anchor:    the task's parent id
//   recursive: the parent of each id found so far
// It stops at the top task, whose parent_id is NULL (a NULL id matches no row).
// Only Done ancestors change; To-do / In-progress ones are left as they are.
// Raw SQL skips Prisma's @updatedAt, so updated_at is set here explicitly.
async function reopenDoneAncestors(tx: Prisma.TransactionClient, taskId: number): Promise<void> {
  await tx.$executeRaw`
    WITH RECURSIVE ancestors AS (
      SELECT parent_id AS id FROM tasks WHERE id = ${taskId}
      UNION ALL
      SELECT t.parent_id FROM tasks t
      INNER JOIN ancestors a ON t.id = a.id
    )
    UPDATE tasks
    SET    status = 'In-progress', updated_at = now()
    WHERE  id IN (SELECT id FROM ancestors)
      AND  status = 'Done'
  `;
}

// Sets a task's skills by hand — used when automatic (LLM) identification failed.
// Returns null if the task does not exist (the controller turns that into 404).
// Throws AppError(409) unless the task is 'failed', and AppError(400) for unknown skill ids.
export async function setTaskSkills(taskId: number, skillIds: number[]) {
  const task = await prisma.task.findUnique({
    where:  { id: taskId },
    select: { skillsStatus: true },
  });
  if (!task) return null;

  // Only allowed after the LLM gave up.
  //  - 'identifying': the background job is still running and would overwrite our skills.
  //  - 'ready': skills are already set, and a developer may already be assigned —
  //    changing the skills could leave them on a task they are not qualified for.
  if (task.skillsStatus === 'identifying') {
    throw new AppError(
      409,
      'Cannot set skills yet: they are still being identified automatically. Try again in a moment.',
    );
  }
  if (task.skillsStatus === 'ready') {
    throw new AppError(
      409,
      "This task's skills are already set. Skills can only be set manually when automatic identification has failed.",
    );
  }

  // Remove duplicates — duplicates would break the task_skills primary key (task_id, skill_id)
  const uniqueIds = [...new Set(skillIds)];

  // Every id must be a real skill (clean 400 instead of a raw foreign-key error)
  await assertSkillsExist(uniqueIds);

  // Save the skills and mark the task ready — all or nothing (same as the LLM path)
  await prisma.$transaction([
    prisma.taskSkill.deleteMany({ where: { taskId } }),
    prisma.taskSkill.createMany({
      data: uniqueIds.map((skillId) => ({ taskId, skillId })),
    }),
    prisma.task.update({
      where: { id: taskId },
      data:  { skillsStatus: 'ready' },
    }),
  ]);

  return getTask(taskId);
}
