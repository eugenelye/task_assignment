import type { Request, Response } from 'express';
import { z } from 'zod';
import * as taskService from '../services/tasks';
// parseIdParam + handleError are shared by all controllers (src/lib/http.ts)
import { parseIdParam, handleError } from '../lib/http';

// ─── Zod validation schemas ───────────────────────────────────────────────────

// ─── Size limits for one create request ─────────────────────────────────────
// Without limits, one 84 kB request created 6,000 tasks, and every task without
// skills starts a background LLM call (cost + rate-limit risk). Exported so tests
// and docs use the same numbers.
export const MAX_TASKS_PER_REQUEST = 100; // the root task counts
export const MAX_DEPTH = 10;              // root = level 1
export const MAX_TITLE_LENGTH = 200;

// Recursive schema — a task can contain subtasks, which can contain subtasks.
// z.lazy() defers evaluation so the self-reference does not cause an infinite loop.
// The type annotation z.ZodType<T> tells TypeScript what shape this schema produces.
const TaskNodeSchema: z.ZodType<taskService.CreateTaskInput> = z.lazy(() =>
  z.object({
    // .trim() runs FIRST: removes spaces/tabs/newlines at both ends, then min(1) checks
    // what is left → "   " becomes "" and fails. The trimmed value is also what gets saved.
    // .max() also counts the trimmed text, so surrounding spaces never push it over.
    title: z
      .string()
      .trim()
      .min(1, 'Title is required')
      .max(MAX_TITLE_LENGTH, `Title must be at most ${MAX_TITLE_LENGTH} characters`),
    skillIds: z.array(z.number().int().positive()).optional(),
    subtasks: z.array(TaskNodeSchema).optional(),
  }),
);

// Number of tasks in a tree (the task itself + all descendants)
function countTasks(task: taskService.CreateTaskInput): number {
  return 1 + (task.subtasks ?? []).reduce((sum, sub) => sum + countTasks(sub), 0);
}

// Number of levels: a task with no subtasks = 1
function treeDepth(task: taskService.CreateTaskInput): number {
  return 1 + Math.max(0, ...(task.subtasks ?? []).map(treeDepth));
}

// The schema for the WHOLE request = a valid task tree + the size limits.
// The limits are checked once, on the root (not on every node), by .superRefine():
// it runs after the tree's shape is valid and can add our own issues, which come
// back in the same { error: [{ message, path }] } format as any Zod error.
const CreateTaskSchema = TaskNodeSchema.superRefine((root, ctx) => {
  const count = countTasks(root);
  if (count > MAX_TASKS_PER_REQUEST) {
    ctx.addIssue({
      code: 'custom',
      message: `A request can create at most ${MAX_TASKS_PER_REQUEST} tasks (this one has ${count}).`,
    });
  }
  const depth = treeDepth(root);
  if (depth > MAX_DEPTH) {
    ctx.addIssue({
      code: 'custom',
      message: `Subtasks can be nested at most ${MAX_DEPTH} levels deep (this one has ${depth}).`,
    });
  }
});

const AssignDeveloperSchema = z.object({
  // null means unassign; a positive integer means assign that developer
  developerId: z.number().int().positive().nullable(),
});

const UpdateStatusSchema = z.object({
  status: z.enum(['To-do', 'In-progress', 'Done']),
});

const SetSkillsSchema = z.object({
  // At least one skill: a task with zero skills would accept ANY developer
  skillIds: z.array(z.number().int().positive()).min(1, 'At least one skill is required'),
});

// ─── Handlers ─────────────────────────────────────────────────────────────────

// GET /api/tasks
// Returns all top-level tasks. Each task includes its subtasks nested inside.
export async function listTasks(_req: Request, res: Response) {
  try {
    const tasks = await taskService.listRootTasks();
    res.json(tasks);
  } catch (err) {
    handleError(res, err);
  }
}

// GET /api/tasks/:id
// Returns one specific task by ID, with subtasks nested inside.
export async function getTask(req: Request, res: Response) {
  try {
    // req.params.id is always a string — convert to number
    const id = parseIdParam(req, 'task');
    const task = await taskService.getTask(id);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json(task);
  } catch (err) {
    handleError(res, err);
  }
}

// POST /api/tasks
// Creates a new task. The body can include a subtasks array for creating a tree at once.
export async function createTask(req: Request, res: Response) {
  try {
    const input = CreateTaskSchema.parse(req.body);
    const rootId = await taskService.createTaskTree(input);
    // Fetch the full task (with skills and subtasks) to return in the response
    const task = await taskService.getTask(rootId);
    res.status(201).json(task);
  } catch (err) {
    handleError(res, err);
  }
}

// PUT /api/tasks/:id/assign
// Assigns or unassigns a developer. The service enforces the skill-match rule.
export async function assignDeveloper(req: Request, res: Response) {
  try {
    const id = parseIdParam(req, 'task');
    const { developerId } = AssignDeveloperSchema.parse(req.body);
    const task = await taskService.assignDeveloper(id, developerId);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json(task);
  } catch (err) {
    handleError(res, err);
  }
}

// PUT /api/tasks/:id/status
// Updates the status of a task. The service enforces the Done-rule
// (all subtasks must be Done before a parent can be marked Done).
export async function updateStatus(req: Request, res: Response) {
  try {
    const id = parseIdParam(req, 'task');
    const { status } = UpdateStatusSchema.parse(req.body);
    const task = await taskService.updateStatus(id, status);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json(task);
  } catch (err) {
    handleError(res, err);
  }
}

// PUT /api/tasks/:id/skills
// Sets a task's skills by hand. Only allowed when automatic (LLM)
// identification failed after all retries — the service enforces this.
export async function setSkills(req: Request, res: Response) {
  try {
    const id = parseIdParam(req, 'task');
    const { skillIds } = SetSkillsSchema.parse(req.body);
    const task = await taskService.setTaskSkills(id, skillIds);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json(task);
  } catch (err) {
    handleError(res, err);
  }
}
