import { useState } from 'react';
import type { Task } from '../../api/types';
import SkillPill from '../SkillPill';
import SkillPicker from './SkillPicker';
import { SpinnerIcon, WarningIcon } from '../icons';

// The "Skills" column. Shows one of the three skillsStatus states from the backend:
//   identifying → spinner chip (the LLM is still working; the list polls until it's done)
//   failed      → warning chip + "Pick skills" button (the LLM gave up after 3 attempts)
//   ready       → one pill per skill
export default function SkillsCell({ task }: { task: Task }) {
  const [picking, setPicking] = useState(false);

  if (task.skillsStatus === 'identifying') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
        <SpinnerIcon />
        Identifying skills…
      </span>
    );
  }

  if (task.skillsStatus === 'failed') {
    if (picking) return <SkillPicker task={task} onClose={() => setPicking(false)} />;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20"
          title="Automatic skill identification failed — the required skills must be chosen manually."
        >
          <WarningIcon />
          Couldn't identify
        </span>
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="text-xs font-medium text-brand-600 hover:text-brand-700 hover:underline"
        >
          Pick skills
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {task.taskSkills.map(({ skill }) => (
        <SkillPill key={skill.id} skill={skill} />
      ))}
    </div>
  );
}
