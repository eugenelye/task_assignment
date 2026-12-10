import { Router } from 'express';
import { listSkills, getSkill } from '../controllers/skills';

const router = Router();

// GET /api/skills      → return all skills
// GET /api/skills/:id  → return one specific skill
router.get('/',    listSkills);
router.get('/:id', getSkill);

export default router;
