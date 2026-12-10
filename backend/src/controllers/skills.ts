import type { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { parseIdParam, handleError } from '../lib/http';

// GET /api/skills
// Returns all skills, ordered alphabetically.
export async function listSkills(_req: Request, res: Response) {
  try {
    const skills = await prisma.skill.findMany({
      orderBy: { name: 'asc' },
    });
    res.json(skills);
  } catch (err) {
    // Shared handler: AppError → its code (e.g. 400 bad id); anything else → logged + generic 500
    handleError(res, err);
  }
}

// GET /api/skills/:id
// Returns one skill by ID, including which developers have it and which tasks need it.
export async function getSkill(req: Request, res: Response) {
  try {
    // Validated: "abc", "1.5", "0", "-1" → 400 before reaching Prisma
    const id = parseIdParam(req, 'skill');
    const skill = await prisma.skill.findUnique({
      where: { id },
      include: {
        developerSkills: { include: { developer: true } },
        taskSkills:      { include: { task: true } },
      },
    });
    if (!skill) return res.status(404).json({ error: 'Skill not found' });
    res.json(skill);
  } catch (err) {
    // Shared handler: AppError → its code (e.g. 400 bad id); anything else → logged + generic 500
    handleError(res, err);
  }
}
