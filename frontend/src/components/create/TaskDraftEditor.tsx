import type { Skill } from '../../api/types';
import type { DraftTask } from '../../lib/draft';
import SkillToggleGroup from '../SkillToggleGroup';
import { toggleId } from '../../lib/toggle';
import { PlusIcon, SparklesIcon, XIcon } from '../icons';
import { MAX_DEPTH, MAX_TITLE_LENGTH } from '../../lib/limits';

// One task in the Create form: title + skills + its subtasks.
// Like TaskRow, it renders ITSELF for each subtask (recursion) → any depth.
//
// It does not keep the data itself: the page owns the whole draft tree, and this
// component reports changes up with onChange / onAddSubtask / onRemove (by key).
//
// Numbering like the brief's wireframe: 1 → 1.1, 1.2 → 1.1.1 …
// The number is NOT stored in the draft: each parent passes `${number}.${index + 1}`
// to its children on every render, so removing 1.1 automatically turns 1.2 into 1.1.
export default function TaskDraftEditor({
  draft,
  number = '1',
  depth = 0,
  skills,
  invalid,
  showErrors,
  atTaskLimit,
  onChange,
  onAddSubtask,
  onRemove,
}: {
  draft: DraftTask;
  number?: string; // "1", "1.2", "1.2.1" …
  depth?: number;
  skills: Skill[];
  invalid: Set<string>; // keys with an empty title
  showErrors: boolean; // only after the first Save attempt — don't shout at an empty new form
  atTaskLimit: boolean; // the form already has MAX_TASKS_PER_REQUEST tasks (reason shown once, in the page footer)
  onChange: (key: string, change: (d: DraftTask) => DraftTask) => void;
  onAddSubtask: (parentKey: string) => void;
  onRemove: (key: string) => void;
}) {
  const isRoot = depth === 0;
  const hasError = showErrors && invalid.has(draft.key);
  const inputId = `title-${draft.key}`;
  const errorId = `${inputId}-error`;

  // Can this draft get a subtask? Same limits as the backend (lib/limits.ts).
  // depth 0 = level 1, so a subtask of this draft would be at level depth + 2.
  //  - depth limit: about THIS draft → its reason is shown right here
  //  - task limit: about the WHOLE form → its reason is shown once, in the page footer
  //    (id "task-limit-note"), instead of repeated under all 100 tasks
  const atDepthLimit = depth + 2 > MAX_DEPTH;
  const addDisabled = atDepthLimit || atTaskLimit;
  const limitNoteId = atDepthLimit ? `${inputId}-limit` : atTaskLimit ? 'task-limit-note' : undefined;

  return (
    <div className={isRoot ? '' : 'mt-3 border-l-2 border-slate-200 pl-2.5 sm:pl-4'}>
      <div className={`rounded-lg border bg-white p-3 sm:p-4 ${isRoot ? 'border-slate-200 shadow-card' : 'border-slate-200'}`}>
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <label htmlFor={inputId} className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-600">
              {/* tabular-nums: digits all the same width, so 1.1 and 1.10 line up */}
              <span className="rounded bg-brand-50 px-1.5 py-0.5 font-semibold tabular-nums text-brand-700">{number}</span>{' '}
              {/* Screen readers hear "1.2 Subtask title" — the number is part of the label */}
              {isRoot ? 'Task title' : 'Subtask title'}
            </label>
            <input
              id={inputId}
              value={draft.title}
              onChange={(e) => onChange(draft.key, (d) => ({ ...d, title: e.target.value }))}
              placeholder={isRoot ? 'e.g. Build checkout page' : 'e.g. Write payment API'}
              // maxLength: the browser stops typing/pasting past 200 characters, matching the
              // backend limit (MAX_TITLE_LENGTH), so the user never hits that 400.
              maxLength={MAX_TITLE_LENGTH}
              // autoFocus runs when the input first APPEARS: on page load (root) and right
              // after "Add subtask" (the new one) — so the user can type immediately.
              autoFocus
              // aria-invalid + aria-describedby: screen readers say "invalid" and read the error text
              aria-invalid={hasError}
              aria-describedby={hasError ? errorId : undefined}
              className={`w-full rounded-md border px-3 py-2 text-base text-slate-900 sm:text-sm placeholder:text-slate-500 focus:outline-none focus:ring-1 ${
                hasError
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500'
                  : 'border-slate-300 focus:border-brand-500 focus:ring-brand-500'
              }`}
            />
            {hasError && (
              <p id={errorId} className="mt-1 text-xs text-red-600">
                Title is required
              </p>
            )}
          </div>

          {!isRoot && (
            <button
              type="button"
              onClick={() => onRemove(draft.key)}
              aria-label={`Remove subtask ${number}${draft.title ? ` ${draft.title}` : ''}`}
              title="Remove this subtask (and its subtasks)"
              className="mt-5 rounded-md p-2 text-slate-500 sm:mt-6 sm:p-1.5 hover:bg-slate-100 hover:text-slate-700"
            >
              <XIcon />
            </button>
          )}
        </div>

        <div className="mt-3">
          <p className="mb-1.5 text-xs font-medium text-slate-600">Required skills</p>
          <SkillToggleGroup
            skills={skills}
            selected={draft.skillIds}
            onToggle={(id) => onChange(draft.key, (d) => ({ ...d, skillIds: toggleId(d.skillIds, id) }))}
            label={`Required skills for ${isRoot ? 'task' : 'subtask'} ${number}`}
          />
          {/* Tells the user what an empty selection MEANS (the brief: skills are identified by an LLM) */}
          <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
            {draft.skillIds.length === 0 ? (
              <>
                <SparklesIcon className="h-3.5 w-3.5 text-brand-400" />
                None selected — skills will be identified automatically
              </>
            ) : (
              'Chosen manually — no automatic identification for this task'
            )}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1">
          <button
            type="button"
            onClick={() => onAddSubtask(draft.key)}
            // Disabled at a limit, with the reason shown next to it (and read by
            // screen readers through aria-describedby) instead of a 400 after Save
            disabled={addDisabled}
            aria-label={`Add subtask to ${number}`}
            aria-describedby={limitNoteId}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-600 hover:bg-brand-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Add subtask
          </button>
          {atDepthLimit && (
            <span id={`${inputId}-limit`} className="text-xs text-slate-500">
              Maximum depth reached ({MAX_DEPTH} levels)
            </span>
          )}
        </div>
      </div>

      {/* Recursion: each subtask is an editor one level deeper, indented with a guide line */}
      {draft.subtasks.map((sub, index) => (
        <TaskDraftEditor
          key={sub.key}
          draft={sub}
          number={`${number}.${index + 1}`}
          depth={depth + 1}
          skills={skills}
          invalid={invalid}
          showErrors={showErrors}
          atTaskLimit={atTaskLimit}
          onChange={onChange}
          onAddSubtask={onAddSubtask}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
}
