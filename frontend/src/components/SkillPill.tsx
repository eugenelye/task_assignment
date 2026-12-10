import type { Skill } from '../api/types';
import { skillStyle } from '../lib/styles';

// A small coloured label for one skill, e.g. (Frontend)
export default function SkillPill({ skill }: { skill: Skill }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${skillStyle(skill)}`}
    >
      {skill.name}
    </span>
  );
}
