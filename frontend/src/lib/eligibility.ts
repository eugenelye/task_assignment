import type { Developer, Task } from '../api/types';

// Which of the task's required skills does this developer NOT have?
// [] = the developer can be assigned (the backend applies the same rule and is the final check).
export function missingSkills(developer: Developer, task: Task): string[] {
  const has = new Set(developer.developerSkills.map((ds) => ds.skillId));
  return task.taskSkills.filter((ts) => !has.has(ts.skillId)).map((ts) => ts.skill.name);
}
