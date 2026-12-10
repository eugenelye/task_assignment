-- Add CHECK constraints: the database itself only accepts the allowed values.
-- The API already validates these with Zod (src/controllers/tasks.ts); this is
-- defence in depth, so raw SQL or a bug cannot store e.g. status = 'Banana'.
--
-- A CHECK constraint is a condition every row must satisfy. Postgres tests it on
-- every INSERT and UPDATE, and rejects the statement if it is false.
-- When added, Postgres also checks all EXISTING rows; the migration fails (and
-- changes nothing) if any row breaks the rule.
--
-- Prisma's schema language cannot express CHECK constraints, so they live here
-- (like the trigger). Keep these lists in step with the Zod enums.

ALTER TABLE "tasks"
    ADD CONSTRAINT "tasks_status_check"
    CHECK ("status" IN ('To-do', 'In-progress', 'Done'));

ALTER TABLE "tasks"
    ADD CONSTRAINT "tasks_skills_status_check"
    CHECK ("skills_status" IN ('ready', 'identifying', 'failed'));
