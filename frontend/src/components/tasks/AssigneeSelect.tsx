import type { Task } from '../../api/types';
import { useAssignDeveloper, useDevelopers } from '../../api/hooks';
import { getErrorMessage } from '../../api/errors';
import { missingSkills } from '../../lib/eligibility';
import { initials } from '../../lib/styles';
import { useToast } from '../toast/useToast';
import { ChevronDownIcon } from '../icons';

// The "Assignee" column: a native <select> of developers.
// Only developers with ALL the task's skills can be picked; the others are listed
// greyed out with what they lack, e.g. "Bob — needs Frontend", so the rule is visible.
export default function AssigneeSelect({ task }: { task: Task }) {
  const developers = useDevelopers();
  const assign = useAssignDeveloper();
  const toast = useToast();

  // Skills unknown → nobody can be checked → the backend would answer 409, so block it here
  const skillsKnown = task.skillsStatus === 'ready';

  // Optimistic: while saving, show the developer just picked
  const selectedId = assign.isPending ? assign.variables.developerId : task.developerId;
  const selectedName =
    developers.data?.find((d) => d.id === selectedId)?.name ?? task.developer?.name ?? null;

  function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
    // "" = the Unassigned option → send null (the backend un-assigns)
    const developerId = e.target.value === '' ? null : Number(e.target.value);
    assign.mutate(
      { taskId: task.id, developerId },
      { onError: (err) => toast.error(getErrorMessage(err)) },
    );
  }

  const disabled = !skillsKnown || developers.isPending || assign.isPending;

  return (
    <div className="relative flex items-center">
      {/* Avatar on top of the select's left edge (pointer-events-none = clicks go through) */}
      <span
        className={`pointer-events-none absolute left-1.5 grid h-6 w-6 place-items-center rounded-full text-[10px] font-semibold ${
          selectedName ? 'bg-slate-200 text-slate-700' : 'border border-dashed border-slate-300 text-slate-400'
        }`}
        aria-hidden="true"
      >
        {selectedName ? initials(selectedName) : '?'}
      </span>

      <select
        value={selectedId ?? ''}
        onChange={onChange}
        disabled={disabled}
        aria-label={`Assignee of ${task.title}`}
        title={
          task.skillsStatus === 'identifying'
            ? 'Wait until the required skills are identified'
            : task.skillsStatus === 'failed'
              ? 'Pick the required skills first'
              : undefined
        }
        className={`w-full cursor-pointer appearance-none truncate rounded-md border border-transparent bg-transparent py-1.5 pl-9 pr-7 text-sm hover:border-slate-200 hover:bg-white max-lg:border-slate-200 max-lg:bg-white focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:cursor-not-allowed disabled:hover:border-transparent disabled:hover:bg-transparent ${
          selectedName ? 'text-slate-700' : 'text-slate-500'
        }`}
      >
        {/* While disabled the select shows its first option, so make that the reason */}
        {!skillsKnown && !selectedName ? (
          <option value="">
            {task.skillsStatus === 'identifying' ? 'Waiting for skills…' : 'Pick skills first'}
          </option>
        ) : (
          <option value="">Unassigned</option>
        )}

        {developers.data?.map((dev) => {
          const missing = missingSkills(dev, task);
          // The current assignee stays selectable, so the select can show them
          const eligible = missing.length === 0 || dev.id === task.developerId;
          return (
            <option key={dev.id} value={dev.id} disabled={!eligible}>
              {dev.name}
              {eligible ? '' : ` — needs ${missing.join(', ')}`}
            </option>
          );
        })}

        {/* Developers not loaded yet: still render the current assignee so the value shows */}
        {!developers.data && task.developer && (
          <option value={task.developer.id}>{task.developer.name}</option>
        )}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-400" />
    </div>
  );
}
