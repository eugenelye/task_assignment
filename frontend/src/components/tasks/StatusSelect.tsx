import type { Task, TaskStatus } from '../../api/types';
import { useUpdateStatus } from '../../api/hooks';
import { getErrorMessage } from '../../api/errors';
import { STATUS_STYLES, STATUSES } from '../../lib/styles';
import { allSubtasksDone } from '../../lib/tree';
import { useToast } from '../toast/useToast';
import { ChevronDownIcon } from '../icons';

// The "Status" column: a native <select> dressed up to look like the status chip.
// Native = keyboard (arrows / Enter / Esc) and screen readers work out of the box.
export default function StatusSelect({ task }: { task: Task }) {
  const updateStatus = useUpdateStatus();
  const toast = useToast();

  // While the request is in flight, show the value the user just picked
  // (mutation.variables = the argument passed to mutate). Otherwise the server's value.
  const status: TaskStatus = updateStatus.isPending ? updateStatus.variables.status : task.status;
  const style = STATUS_STYLES[status];

  // Same rule as the backend: Done only when every subtask (any depth) is Done.
  // The backend still checks — this only explains the rule BEFORE the user tries.
  const canBeDone = allSubtasksDone(task);

  function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value as TaskStatus;
    updateStatus.mutate(
      { taskId: task.id, status: next },
      { onError: (err) => toast.error(getErrorMessage(err)) },
    );
  }

  return (
    // relative: the dot and chevron are positioned on top of the select
    <div className={`relative inline-flex items-center rounded-full ${style.chip}`}>
      <span className={`pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      <select
        value={status}
        onChange={onChange}
        disabled={updateStatus.isPending}
        aria-label={`Status of ${task.title}`}
        // appearance-none hides the browser's own arrow; bg-transparent lets the chip colour show.
        // Fixed width: a <select> otherwise sizes itself to its LONGEST option — on rows where
        // "Done — finish subtasks first" appears, the chip spilled into the Assignee column.
        className="w-[7.5rem] cursor-pointer appearance-none rounded-full bg-transparent py-1 pl-6 pr-7 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-wait"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s} disabled={s === 'Done' && !canBeDone && task.status !== 'Done'}>
            {STATUS_STYLES[s].label}
            {s === 'Done' && !canBeDone && task.status !== 'Done' ? ' — finish subtasks first' : ''}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-60" />
    </div>
  );
}
