import { useState } from 'react';
import type { Task } from '../../api/types';
import { useSetTaskSkills, useSkills } from '../../api/hooks';
import { getErrorMessage } from '../../api/errors';
import { useToast } from '../toast/useToast';
import SkillToggleGroup from '../SkillToggleGroup';
import { toggleId } from '../../lib/toggle';

// Shown inside the Skills cell when the LLM failed (skillsStatus = 'failed').
// The user toggles the skills the task needs, then Save → PUT /api/tasks/:id/skills.
// Rendered inline (not a pop-over) so the table's rounded, overflow-hidden edges can't clip it.
export default function SkillPicker({ task, onClose }: { task: Task; onClose: () => void }) {
  const skills = useSkills();
  const setSkills = useSetTaskSkills();
  const toast = useToast();
  const [selected, setSelected] = useState<number[]>([]);

  // mutateAsync (not mutate + onSuccess callback): once the save succeeds, the refetched
  // task is 'ready', so SkillsCell swaps this picker for pills — the picker UNMOUNTS.
  // React Query skips mutate()'s per-call callbacks for an unmounted component, so the
  // toast would silently never show. The promise from mutateAsync always settles.
  async function save() {
    try {
      await setSkills.mutateAsync({ taskId: task.id, skillIds: selected });
      toast.success(`Skills saved for "${task.title}"`);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  if (skills.isPending) return <p className="text-xs text-slate-500">Loading skills…</p>;
  if (skills.isError) return <p className="text-xs text-red-600">{getErrorMessage(skills.error)}</p>;

  return (
    <div className="space-y-2">
      <SkillToggleGroup
        skills={skills.data}
        selected={selected}
        onToggle={(id) => setSelected((prev) => toggleId(prev, id))}
        label={`Required skills for ${task.title}`}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={selected.length === 0 || setSkills.isPending} // backend requires at least 1
          className="rounded-md bg-brand-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {setSkills.isPending ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={setSkills.isPending}
          className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
