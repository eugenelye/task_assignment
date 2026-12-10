import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../errors';

// Shared by every controller, so all endpoints validate ids and report errors
// the same way.

// ─── parseIdParam ─────────────────────────────────────────────────────────────
// The :id in the URL, e.g. "5" in /api/tasks/5.
// z.coerce.number() turns the string "5" into the number 5 ("abc" → NaN, which fails).
// .int() rejects "1.5" (Prisma would silently cut it to 1 and return the WRONG record);
// .positive() rejects "0" and "-1" (ids start at 1).
const IdSchema = z.coerce.number().int().positive();

// Reads and validates req.params.id. Throws AppError(400) for anything that is
// not a positive whole number — before it can reach Prisma.
// `label` is only used in the error message: "Invalid task id", "Invalid skill id", …
export function parseIdParam(req: Request, label: string): number {
  const result = IdSchema.safeParse(req.params.id);
  if (!result.success) {
    throw new AppError(400, `Invalid ${label} id: must be a positive whole number.`);
  }
  return result.data;
}

// ─── handleError ──────────────────────────────────────────────────────────────
// Rule: only errors WE created on purpose (ZodError, AppError) send their
// message to the client. Anything else is unexpected — its message may contain
// internal details (SQL, file paths), so the client gets a generic 500 and the
// real error goes to the server log only.
export function handleError(res: Response, err: unknown) {
  if (err instanceof z.ZodError) {
    // Validation failed — return the list of issues so the client knows what was wrong
    return res.status(400).json({ error: err.issues });
  }
  if (err instanceof AppError) {
    // A rule violation thrown on purpose, with its own status code
    // (bad id 400, skill mismatch 400, Done blocked 400, skills not ready 409, …)
    return res.status(err.statusCode).json({ error: err.message });
  }
  // Unexpected: log everything for the developer, reveal nothing to the client.
  // res.req is the request this response belongs to: method + URL say WHICH call failed.
  console.error(`[API] Unexpected error on ${res.req.method} ${res.req.originalUrl}:`, err);
  return res.status(500).json({ error: 'Internal server error' });
}
