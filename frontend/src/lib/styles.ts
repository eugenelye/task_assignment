import type { TaskStatus } from '../api/types';

// Colour rules shared by every page, so a skill or status looks the same everywhere.
//
// Tailwind only includes classes it can SEE written out in the source code, so every
// class below is spelled out in full (building names like `bg-${colour}-50` would not work).

// ─── Skills ───────────────────────────────────────────────────────────────────
// Known skills get a fixed colour. Skills are loaded from the database, so a skill
// added later (e.g. "DevOps") gets a colour from the fallback list, chosen by its id —
// the same skill always gets the same colour.
const KNOWN_SKILL_STYLES: Record<string, string> = {
  Frontend: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  Backend:  'bg-violet-50 text-violet-700 ring-violet-600/20',
};

const FALLBACK_SKILL_STYLES = [
  'bg-teal-50 text-teal-700 ring-teal-600/20',
  'bg-orange-50 text-orange-700 ring-orange-600/20',
  'bg-pink-50 text-pink-700 ring-pink-600/20',
  'bg-lime-50 text-lime-700 ring-lime-600/20',
];

export function skillStyle(skill: { id: number; name: string }): string {
  return (
    KNOWN_SKILL_STYLES[skill.name] ??
    FALLBACK_SKILL_STYLES[skill.id % FALLBACK_SKILL_STYLES.length]
  );
}

// ─── Statuses ─────────────────────────────────────────────────────────────────
// Neutral → amber → green: To-do is quiet, In-progress draws attention, Done is calm/positive.
// Every status always shows its LABEL too — colour is never the only signal.
export const STATUS_STYLES: Record<TaskStatus, { chip: string; dot: string; label: string }> = {
  'To-do':       { chip: 'bg-slate-100 text-slate-700',   dot: 'bg-slate-400',   label: 'To-do' },
  'In-progress': { chip: 'bg-amber-50 text-amber-800',    dot: 'bg-amber-500',   label: 'In progress' },
  'Done':        { chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', label: 'Done' },
};

export const STATUSES: TaskStatus[] = ['To-do', 'In-progress', 'Done'];

// ─── Avatars ──────────────────────────────────────────────────────────────────
// "Alice" → "AL", "Mary Jane" → "MJ"
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
}
