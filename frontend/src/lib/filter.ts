import type { Task, TaskStatus } from '../api/types';
import { STATUSES } from './styles';

// Filtering the task TREE for the list page (status buttons + search box).
//
// Rule: a task is SHOWN if it matches, or if any task below it matches —
// so a matching subtask always appears under its parents (they give it context).
// Parents shown only for context are greyed out by TaskRow.
//
// We do NOT build a cut-down copy of the tree. We only compute WHICH ids to show,
// and TaskRow skips the others. The task objects stay complete, so
// "1/2 subtasks done" and the Done rule (allSubtasksDone) still see ALL subtasks.

export type StatusFilter = 'all' | TaskStatus;

export interface TaskFilter {
  status: StatusFilter;
  query: string; // search text, as typed
}

export interface FilterResult {
  visible: Set<number>; // ids to render (matches + their ancestors)
  matched: Set<number>; // ids that match themselves
}

// Read the status from the URL safely: anything unknown (?status=banana) → 'all'
export function parseStatusFilter(value: string | null): StatusFilter {
  return STATUSES.includes(value as TaskStatus) ? (value as TaskStatus) : 'all';
}

export function isFilterActive(f: TaskFilter): boolean {
  return f.status !== 'all' || f.query.trim() !== '';
}

function matches(task: Task, f: TaskFilter): boolean {
  const q = f.query.trim().toLowerCase();
  const statusOk = f.status === 'all' || task.status === f.status;
  const queryOk = q === '' || task.title.toLowerCase().includes(q); // case-insensitive
  return statusOk && queryOk;
}

export function filterTasks(tasks: Task[], f: TaskFilter): FilterResult {
  const visible = new Set<number>();
  const matched = new Set<number>();

  // Returns true if this task (or anything below it) should be shown.
  // Children are visited FIRST, so a parent knows whether any descendant matched.
  function visit(task: Task): boolean {
    // map() visits EVERY child (some() alone would stop at the first true and miss the rest)
    const anyChildVisible = task.subtasks.map(visit).some(Boolean);
    const isMatch = matches(task, f);
    if (isMatch) matched.add(task.id);
    if (isMatch || anyChildVisible) visible.add(task.id);
    return isMatch || anyChildVisible;
  }

  tasks.forEach(visit);
  return { visible, matched };
}
