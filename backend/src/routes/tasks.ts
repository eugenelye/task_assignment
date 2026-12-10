import { Router } from 'express';
import {
  listTasks,
  createTask,
  getTask,
  assignDeveloper,
  updateStatus,
  setSkills,
} from '../controllers/tasks';

const router = Router();

// GET  /api/tasks            → return all top-level tasks (subtasks nested inside)
// POST /api/tasks            → create a new task (and optional subtask tree)
// GET  /api/tasks/:id        → return one specific task
// PUT  /api/tasks/:id/assign → assign or unassign a developer
// PUT  /api/tasks/:id/status → change status ("To-do", "In-progress" or "Done")
// PUT  /api/tasks/:id/skills → set skills by hand (only after LLM identification failed)
router.get('/',           listTasks);
router.post('/',          createTask);
router.get('/:id',        getTask);
router.put('/:id/assign', assignDeveloper);
router.put('/:id/status', updateStatus);
router.put('/:id/skills', setSkills);

export default router;
