import type { Skill } from '../api/types';
import { skillStyle } from '../lib/styles';
import { CheckIcon } from './icons';

// A row of on/off skill pills. Shared by the "Pick skills" picker (Task List) and the
// Create Task form, so choosing skills looks and works the same everywhere.
export default function SkillToggleGroup({
  skills,
  selected,
  onToggle,
  label,
}: {
  skills: Skill[];
  selected: number[];
  onToggle: (skillId: number) => void;
  label: string; // read by screen readers, e.g. "Required skills for Build login page"
}) {
  return (
    // role="group" + aria-label: screen readers announce these toggles as one set
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {skills.map((skill) => {
        const on = selected.includes(skill.id);
        return (
          <button
            key={skill.id}
            type="button" // inside a <form>, a plain <button> would SUBMIT it
            onClick={() => onToggle(skill.id)}
            aria-pressed={on} // toggle button: announced as "pressed" / "not pressed"
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset transition ${
              on ? skillStyle(skill) : 'bg-white text-slate-500 ring-slate-300 hover:ring-slate-400'
            }`}
          >
            {on && <CheckIcon className="h-3 w-3" />}
            {skill.name}
          </button>
        );
      })}
    </div>
  );
}
