// TypeScript shapes of the backend's JSON responses.
// They mirror the Prisma models + `include`s in the backend (services/tasks.ts,
// controllers/developers.ts, controllers/skills.ts). Dates arrive as ISO strings in JSON.

export type TaskStatus = 'To-do' | 'In-progress' | 'Done';

// Where a task's skills come from (see backend Fix C/D):
//   identifying → LLM still working · ready → skills known · failed → user must pick skills
export type SkillsStatus = 'identifying' | 'ready' | 'failed';

export interface Skill {
  id: number;
  name: string;
}

// One row of the task_skills join table, with the skill included
export interface TaskSkill {
  taskId: number;
  skillId: number;
  skill: Skill;
}

export interface DeveloperSummary {
  id: number;
  name: string;
}

export interface Task {
  id: number;
  title: string;
  status: TaskStatus;
  skillsStatus: SkillsStatus;
  developerId: number | null;
  parentId: number | null;
  createdAt: string;
  updatedAt: string;
  // Always present at every depth: the backend builds the whole tree (Frontend Step 3a)
  taskSkills: TaskSkill[];
  developer: DeveloperSummary | null;
  subtasks: Task[]; // empty array = no subtasks
}

// Only the fields the frontend uses. GET /api/developers also returns each developer's
// `tasks` (without their subtasks), but nothing in the UI shows them, so they are
// left out of the type on purpose — the type promises only what we rely on.
export interface Developer {
  id: number;
  name: string;
  developerSkills: { developerId: number; skillId: number; skill: Skill }[];
}

// Request body for POST /api/tasks (recursive, like the backend's Zod schema)
export interface CreateTaskInput {
  title: string;
  skillIds?: number[];
  subtasks?: CreateTaskInput[];
}
