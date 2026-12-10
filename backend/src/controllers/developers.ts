import type { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { parseIdParam, handleError } from '../lib/http';

// The shape of data we return for each developer.
// We include their skills (via developerSkills join) and assigned tasks.
const developerInclude = {
  developerSkills: { include: { skill: true } },
  tasks: {
    include: { taskSkills: { include: { skill: true } } },
  },
} as const;

// GET /api/developers
// Returns all developers, ordered alphabetically, each with their skills and tasks.
export async function listDevelopers(_req: Request, res: Response) {
  try {
    const developers = await prisma.developer.findMany({
      orderBy: { name: 'asc' },
      include: developerInclude,
    });
    res.json(developers);
  } catch (err) {
    // Shared handler: AppError → its code (e.g. 400 bad id); anything else → logged + generic 500
    handleError(res, err);
  }
}

// GET /api/developers/:id
// Returns one developer by ID, or 404 if not found.
export async function getDeveloper(req: Request, res: Response) {
  try {
    // Validated: "abc", "1.5", "0", "-1" → 400 before reaching Prisma
    const id = parseIdParam(req, 'developer');
    const developer = await prisma.developer.findUnique({
      where: { id },
      include: developerInclude,
    });
    if (!developer) return res.status(404).json({ error: 'Developer not found' });
    res.json(developer);
  } catch (err) {
    // Shared handler: AppError → its code (e.g. 400 bad id); anything else → logged + generic 500
    handleError(res, err);
  }
}
