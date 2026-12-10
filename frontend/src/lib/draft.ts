import type { CreateTaskInput } from '../api/types';

// The Create Task form's data: a tree of "drafts" (tasks not saved yet).
// A draft looks like the API's CreateTaskInput, plus a `key`.
//
// Why a key? React needs a STABLE identity for each item in a list. With the array
// index as key, removing subtask #1 of 3 would shift #2 into #1's place — React
// would reuse #1's input box (focus, cursor position) for the wrong subtask.
// A key made once, when the draft is created, never changes.
export interface DraftTask {
  key: string;
  title: string;
  skillIds: number[]; // [] = let the LLM identify the skills
  subtasks: DraftTask[];
}

let nextKey = 1;
export function newDraft(): DraftTask {
  return { key: `draft-${nextKey++}`, title: '', skillIds: [], subtasks: [] };
}

// ─── Immutable updates ────────────────────────────────────────────────────────
// React state must be REPLACED, not changed in place (React compares old vs new
// objects to decide what to re-render). These return a NEW tree: the changed draft
// and its ancestors are new objects; every untouched branch is reused as is.

// Apply `change` to the draft with this key, wherever it is in the tree
export function updateDraft(root: DraftTask, key: string, change: (d: DraftTask) => DraftTask): DraftTask {
  if (root.key === key) return change(root);
  return { ...root, subtasks: root.subtasks.map((s) => updateDraft(s, key, change)) };
}

// Remove the draft with this key (and everything below it). The root itself can't be removed.
export function removeDraft(root: DraftTask, key: string): DraftTask {
  return {
    ...root,
    subtasks: root.subtasks.filter((s) => s.key !== key).map((s) => removeDraft(s, key)),
  };
}

// ─── Validation & conversion ──────────────────────────────────────────────────

// Keys of drafts whose title is empty (or only spaces), in display order (top to bottom)
export function invalidKeys(root: DraftTask): string[] {
  const own = root.title.trim() === '' ? [root.key] : [];
  return [...own, ...root.subtasks.flatMap(invalidKeys)];
}

// True if the user has typed or chosen anything (a title, a skill, or a subtask).
// Used to warn before leaving the page, so an untouched form never asks.
export function hasContent(root: DraftTask): boolean {
  return root.title.trim() !== '' || root.skillIds.length > 0 || root.subtasks.length > 0;
}

export function countDrafts(root: DraftTask): { total: number; automatic: number } {
  const children = root.subtasks.map(countDrafts);
  return {
    total: 1 + children.reduce((n, c) => n + c.total, 0),
    automatic: (root.skillIds.length === 0 ? 1 : 0) + children.reduce((n, c) => n + c.automatic, 0),
  };
}

// Draft tree → request body for POST /api/tasks.
// Titles are trimmed. Empty lists are LEFT OUT: no `skillIds` = "LLM, please identify".
export function toCreateInput(d: DraftTask): CreateTaskInput {
  return {
    title: d.title.trim(),
    ...(d.skillIds.length > 0 && { skillIds: d.skillIds }),
    ...(d.subtasks.length > 0 && { subtasks: d.subtasks.map(toCreateInput) }),
  };
}
