import { useState, type CSSProperties } from 'react';
import type { Task } from '../../api/types';
import type { FilterResult } from '../../lib/filter';
import { ChevronRightIcon } from '../icons';
import SkillsCell from './SkillsCell';
import StatusSelect from './StatusSelect';
import AssigneeSelect from './AssigneeSelect';

// One table row for a task — and, below it, a row for each of its subtasks.
// It renders ITSELF for the subtasks (recursion), passing depth + 1, so trees of
// any depth display without extra code.
export default function TaskRow({
  task,
  depth = 0,
  filter,
}: {
  task: Task;
  depth?: number;
  filter: FilterResult | null; // null = no filter active
}) {
  // Each row remembers whether its subtasks are shown. Expanded by default.
  // (Hooks must run before any early return — React's "rules of hooks".)
  const [expanded, setExpanded] = useState(true);

  // Filtered out (neither it nor anything below it matches) → render nothing
  if (filter && !filter.visible.has(task.id)) return null;
  // Shown only because a subtask matches → greyed-out title, so the matches stand out
  const contextOnly = filter !== null && !filter.matched.has(task.id);

  const hasSubtasks = task.subtasks.length > 0;
  const doneSubtasks = task.subtasks.filter((s) => s.status === 'Done').length;

  return (
    <>
      {/* Two layouts from ONE row (Tailwind "max-lg:" = only below 1024px):
          ≥ 1024px  a normal table row: Task | Skills | Status | Assignee
          < 1024px  a stacked card (the row becomes a 3-column grid):
                      [▸] Title                     ← spans all columns
                          [Frontend] [Backend]      ← spans all columns
                          [● To-do ▾]  [AL Alice ▾] ← status | assignee | (spare width)
          Column 1 is exactly the status select's width (7.5rem, see StatusSelect). It used to be
          `auto`, and the title spanning it made it grow, squeezing the assignee to "Ali…".
          Column 3 (minmax(0,1fr)) takes any extra width, so long titles still use the full card.
          --depth (a CSS variable) indents the whole card by 0.75rem per level — small steps,
          so even deep subtasks keep enough width for both dropdowns. */}
      <tr
        style={{ '--depth': depth } as CSSProperties}
        className="group border-t border-slate-100 hover:bg-slate-50/70 max-lg:relative max-lg:grid max-lg:grid-cols-[7.5rem_minmax(0,16rem)_minmax(0,1fr)] max-lg:justify-start max-lg:gap-x-3 max-lg:gap-y-2 max-lg:py-3 max-lg:pl-[calc(1rem+var(--depth)*0.75rem)] max-lg:pr-4"
      >
        <td className="py-0 pl-4 pr-3 max-lg:col-span-full max-lg:p-0">
          {/* Mobile guide line for subtasks (the desktop spacers below are hidden there) */}
          {depth > 0 && (
            <span
              className="absolute inset-y-0 w-px bg-slate-200 lg:hidden"
              style={{ left: `calc(1rem + ${depth - 1} * 0.75rem + 0.375rem)` }}
              aria-hidden="true"
            />
          )}
          {/* items-stretch: the guide-line spacers fill the full row height, so the
              vertical lines join up from row to row */}
          <div className="flex items-stretch">
            {/* One spacer per ancestor level, each with a thin vertical guide line */}
            {Array.from({ length: depth }, (_, i) => (
              <span key={i} className="relative w-6 shrink-0 max-lg:hidden" aria-hidden="true">
                <span className="absolute inset-y-0 left-3 w-px bg-slate-200" />
              </span>
            ))}

            <div className="flex min-w-0 items-center gap-1.5 py-3 max-lg:py-0">
              {hasSubtasks ? (
                <button
                  type="button"
                  onClick={() => setExpanded((e) => !e)}
                  aria-expanded={expanded}
                  aria-label={`${expanded ? 'Collapse' : 'Expand'} subtasks of ${task.title}`}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-700 max-lg:-ml-1.5 lg:h-5 lg:w-5"
                >
                  <ChevronRightIcon className={`h-4 w-4 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                </button>
              ) : (
                <span className="w-5 shrink-0 max-lg:hidden" aria-hidden="true" /> // keeps titles aligned in the table
              )}

              <div className="min-w-0">
                <p
                  className={`text-sm ${depth === 0 ? 'font-medium' : ''} ${
                    contextOnly ? 'text-slate-500' : depth === 0 ? 'text-slate-900' : 'text-slate-700'
                  }`}
                >
                  {task.title}
                </p>
                {hasSubtasks && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {doneSubtasks}/{task.subtasks.length} subtasks done
                  </p>
                )}
              </div>
            </div>
          </div>
        </td>
        <td className="px-3 py-3 align-middle max-lg:col-span-full max-lg:p-0">
          <SkillsCell task={task} />
        </td>
        <td className="px-3 py-3 align-middle max-lg:p-0">
          <StatusSelect task={task} />
        </td>
        {/* Narrow phones (< 420px, e.g. 360–414px): the assignee gets its own line under
            the status, at full width; next to the status there is too little room once subtasks
            are indented. */}
        <td className="px-3 py-3 pr-4 align-middle max-lg:p-0 max-[419px]:col-span-full">
          <AssigneeSelect task={task} />
        </td>
      </tr>

      {/* Recursion: each subtask is a TaskRow one level deeper */}
      {expanded && task.subtasks.map((sub) => <TaskRow key={sub.id} task={sub} depth={depth + 1} filter={filter} />)}
    </>
  );
}
