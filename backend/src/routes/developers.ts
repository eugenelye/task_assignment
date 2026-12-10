import { Router } from 'express';
import { listDevelopers, getDeveloper } from '../controllers/developers';

const router = Router();

// GET /api/developers      → return all developers with their skills
// GET /api/developers/:id  → return one specific developer
router.get('/',    listDevelopers);
router.get('/:id', getDeveloper);

export default router;
