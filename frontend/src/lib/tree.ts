import type { Task } from '../api/types';

// Small helpers for walking a task tree (a task + its subtasks, any depth).

// Every task in the tree as one flat list (parent first, then its subtasks)
export function flattenTasks(tasks: Task[]): Task[] {
  return tasks.flatMap((t) => [t, ...flattenTasks(t.subtasks)]);
}

// Totals for the page subtitle, e.g. "18 tasks · 5 done" (subtasks included)
export function countTasks(tasks: Task[]): { total: number; done: number } {
  const all = flattenTasks(tasks);
  return { total: all.length, done: all.filter((t) => t.status === 'Done').length };
}

// True if every subtask at every level is Done (or there are no subtasks).
// Mirrors the backend's Done rule, so the UI can explain it BEFORE the user tries.
export function allSubtasksDone(task: Task): boolean {
  return task.subtasks.every((s) => s.status === 'Done' && allSubtasksDone(s));
}
