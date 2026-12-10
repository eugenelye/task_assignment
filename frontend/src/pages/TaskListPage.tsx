import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import PageHeader from '../components/PageHeader';
import TaskTable from '../components/tasks/TaskTable';
import FilterBar from '../components/tasks/FilterBar';
import { PlusIcon } from '../components/icons';
import { useTasks } from '../api/hooks';
import { getErrorMessage } from '../api/errors';
import { countTasks, flattenTasks } from '../lib/tree';
import { filterTasks, isFilterActive, parseStatusFilter, type StatusFilter } from '../lib/filter';
import { STATUSES } from '../lib/styles';

export default function TaskListPage() {
  const tasks = useTasks();

  // The filter lives in the URL (?status=Done&q=login), not in useState:
  // refresh, Back/Forward and a copied link all keep it.
  const [searchParams, setSearchParams] = useSearchParams();
  const status = parseStatusFilter(searchParams.get('status'));
  const query = searchParams.get('q') ?? '';
  // useMemo here keeps the SAME filter object while status and query are unchanged.
  // A plain `{ status, query }` would be a NEW object on every render — and anything
  // that depends on `filter` (the useMemo below) would then recompute every time.
  const filter = useMemo(() => ({ status, query }), [status, query]);

  function updateParam(key: 'status' | 'q', value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === '' || value === 'all') next.delete(key); // defaults are left out → clean URL
        else next.set(key, value);
        return next;
      },
      // replace: typing "login" must not add 5 history entries (Back would undo one letter at a time)
      { replace: true },
    );
  }

  // useMemo: recompute only when the data or the filter changes, not on every render
  // (the list re-renders e.g. every 1.5s while polling). The dependency list names
  // EVERYTHING the calculation reads (ESLint's exhaustive-deps rule checks this);
  // `filter` is stable thanks to the useMemo above, so this is safe.
  const result = useMemo(
    () => (tasks.data && isFilterActive(filter) ? filterTasks(tasks.data, filter) : null),
    [tasks.data, filter],
  );

  // Counts on the status buttons: every task at every level, ignoring the search box
  const statusCounts = useMemo(() => {
    const all = tasks.data ? flattenTasks(tasks.data) : [];
    const counts = { all: all.length } as Record<StatusFilter, number>;
    for (const s of STATUSES) counts[s] = all.filter((t) => t.status === s).length;
    return counts;
  }, [tasks.data]);

  // Subtitle: totals include subtasks at every level
  const counts = tasks.data ? countTasks(tasks.data) : null;
  const subtitle = !counts
    ? 'All tasks, their required skills, status and assignee.'
    : result
      ? `Showing ${result.matched.size} of ${counts.total} ${counts.total === 1 ? 'task' : 'tasks'}`
      : `${counts.total} ${counts.total === 1 ? 'task' : 'tasks'} · ${counts.done} done`;

  const clearFilters = () => setSearchParams({}, { replace: true });

  return (
    <>
      <PageHeader title="Tasks" subtitle={subtitle} />

      {/* Exactly one state is shown: loading, error, empty, no matches, or the table */}
      {tasks.isPending ? (
        <LoadingState />
      ) : tasks.isError ? (
        <ErrorState message={getErrorMessage(tasks.error)} onRetry={() => tasks.refetch()} />
      ) : tasks.data.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <FilterBar
            status={filter.status}
            query={filter.query}
            counts={statusCounts}
            onStatusChange={(s) => updateParam('status', s)}
            onQueryChange={(q) => updateParam('q', q)}
          />
          {result && result.matched.size === 0 ? (
            <NoMatchesState onClear={clearFilters} />
          ) : (
            <TaskTable tasks={tasks.data} filter={result} />
          )}
        </>
      )}
    </>
  );
}

// Grey placeholder bars in the shape of the table ("skeleton"), so the page
// doesn't jump when the data arrives
function LoadingState() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card" aria-busy="true" aria-label="Loading tasks">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-6 border-t border-slate-100 py-4 first:border-t-0">
          <div className="h-3.5 flex-1 rounded bg-slate-200" />
          <div className="h-3.5 w-24 rounded-full bg-slate-100" />
          <div className="h-3.5 w-20 rounded-full bg-slate-100" />
          <div className="h-3.5 w-28 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm" role="alert">
      <p className="font-medium text-red-800">Couldn't load tasks</p>
      <p className="mt-1 text-red-700">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-lg bg-white px-3 py-1.5 font-medium text-red-700 ring-1 ring-inset ring-red-200 hover:bg-red-100"
      >
        Try again
      </button>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
      <p className="text-sm font-medium text-slate-900">No tasks yet</p>
      <p className="mt-1 text-sm text-slate-500">Create your first task — skills can be identified automatically.</p>
      <Link
        to="/tasks/new"
        className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
      >
        <PlusIcon />
        New task
      </Link>
    </div>
  );
}

// Tasks exist, but none match the filter — different from "No tasks yet"
function NoMatchesState({ onClear }: { onClear: () => void }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <p className="text-sm font-medium text-slate-900">No tasks match these filters</p>
      <p className="mt-1 text-sm text-slate-500">Try another status or search term.</p>
      <button
        type="button"
        onClick={onClear}
        className="mt-4 rounded-lg px-3 py-1.5 text-sm font-medium text-brand-600 ring-1 ring-inset ring-brand-200 hover:bg-brand-50"
      >
        Clear filters
      </button>
    </div>
  );
}
