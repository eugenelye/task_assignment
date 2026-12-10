import type { TaskStatus } from '../../api/types';
import { STATUS_STYLES, STATUSES } from '../../lib/styles';
import type { StatusFilter } from '../../lib/filter';

// Above the table: status buttons (with counts) on the left, search box on the right.
// It only DISPLAYS the filter and reports changes; the page owns the filter (in the URL).
export default function FilterBar({
  status,
  query,
  counts,
  onStatusChange,
  onQueryChange,
}: {
  status: StatusFilter;
  query: string;
  counts: Record<StatusFilter, number>;
  onStatusChange: (s: StatusFilter) => void;
  onQueryChange: (q: string) => void;
}) {
  const options: { value: StatusFilter; label: string; dot?: string }[] = [
    { value: 'all', label: 'All' },
    ...STATUSES.map((s: TaskStatus) => ({ value: s, label: STATUS_STYLES[s].label, dot: STATUS_STYLES[s].dot })),
  ];

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      {/* Segmented control: one button per status. aria-pressed tells screen readers which one is on. */}
      {/* flex-wrap: on the narrowest phones (320px) the four buttons don't fit on one line → wrap
          instead of making the whole page scroll sideways. */}
      <div role="group" aria-label="Filter by status" className="flex w-full flex-wrap rounded-lg bg-slate-200/60 p-1 sm:inline-flex sm:w-auto">
        {options.map((o) => {
          const on = status === o.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onStatusChange(o.value)}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-sm font-medium transition sm:flex-none sm:px-3 ${
                on ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {o.dot && <span className={`h-1.5 w-1.5 rounded-full ${o.dot}`} aria-hidden="true" />}
              {o.label}
              <span className={`text-xs tabular-nums ${on ? 'text-slate-500' : 'text-slate-600'}`}>{counts[o.value]}</span>
            </button>
          );
        })}
      </div>

      {/* type="search" gives a clear (×) button in most browsers and the right mobile keyboard */}
      <div className="relative w-full sm:w-72">
        <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.45 4.39l3.08 3.08a.75.75 0 1 1-1.06 1.06l-3.08-3.08A7 7 0 0 1 2 9Z" clipRule="evenodd" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search tasks…"
          aria-label="Search tasks by title"
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-base text-slate-800 sm:text-sm placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
      </div>
    </div>
  );
}
