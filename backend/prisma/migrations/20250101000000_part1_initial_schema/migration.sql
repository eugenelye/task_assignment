-- Part 1: Initial schema
-- Creates all core tables. parent_id is intentionally absent —
-- subtask support is added separately in the Part 4 migration.

-- ─── Create tables ────────────────────────────────────────────────────────────

CREATE TABLE "skills" (
    "id"   SERIAL       NOT NULL,  -- SERIAL = auto-incrementing integer
    "name" VARCHAR(100) NOT NULL,
    CONSTRAINT "skills_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "developers" (
    "id"   SERIAL       NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    CONSTRAINT "developers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "developer_skills" (
    "developer_id" INTEGER NOT NULL,
    "skill_id"     INTEGER NOT NULL,
    CONSTRAINT "developer_skills_pkey" PRIMARY KEY ("developer_id", "skill_id")
);

CREATE TABLE "tasks" (
    "id"            SERIAL      NOT NULL,
    "title"         TEXT        NOT NULL,
    "status"        VARCHAR(20) NOT NULL DEFAULT 'To-do',
    "developer_id"  INTEGER,              -- nullable: task can be unassigned
    "skills_status" VARCHAR(20) NOT NULL DEFAULT 'ready',
    "created_at"    TIMESTAMPTZ NOT NULL DEFAULT now(),
    "updated_at"    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "task_skills" (
    "task_id"  INTEGER NOT NULL,
    "skill_id" INTEGER NOT NULL,
    CONSTRAINT "task_skills_pkey" PRIMARY KEY ("task_id", "skill_id")
);

-- ─── Indexes ──────────────────────────────────────────────────────────────────

-- Ensures no two skills share the same name (e.g. cannot have two "Frontend" rows)
CREATE UNIQUE INDEX "skills_name_key" ON "skills"("name");

-- ─── Foreign keys ─────────────────────────────────────────────────────────────
-- Foreign keys enforce referential integrity — a value in a column must exist
-- as a valid ID in the referenced table.

ALTER TABLE "developer_skills"
    ADD CONSTRAINT "developer_skills_developer_id_fkey"
    FOREIGN KEY ("developer_id") REFERENCES "developers"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
-- ON DELETE CASCADE: if a developer is deleted, remove their skill rows too

ALTER TABLE "developer_skills"
    ADD CONSTRAINT "developer_skills_skill_id_fkey"
    FOREIGN KEY ("skill_id") REFERENCES "skills"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
-- ON DELETE CASCADE: if a skill is deleted, remove all assignments of that skill

ALTER TABLE "tasks"
    ADD CONSTRAINT "tasks_developer_id_fkey"
    FOREIGN KEY ("developer_id") REFERENCES "developers"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
-- ON DELETE SET NULL: if a developer is deleted, tasks stay but become unassigned

ALTER TABLE "task_skills"
    ADD CONSTRAINT "task_skills_task_id_fkey"
    FOREIGN KEY ("task_id") REFERENCES "tasks"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
-- ON DELETE CASCADE: if a task is deleted, remove its skill requirement rows too

ALTER TABLE "task_skills"
    ADD CONSTRAINT "task_skills_skill_id_fkey"
    FOREIGN KEY ("skill_id") REFERENCES "skills"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── Trigger: enforce skill-match rule at the database level ──────────────────
-- This is a defence-in-depth measure on top of the application-layer check.
-- Even if someone writes directly to the database (bypassing the API),
-- this trigger will reject any assignment where the developer is missing a skill.

-- Step 1: create the function that contains the check logic
CREATE OR REPLACE FUNCTION check_task_assignee_skills()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- Only run the check when a developer is being assigned (not when unassigning)
  IF NEW.developer_id IS NOT NULL THEN

    -- Check: does this developer have ALL skills the task requires?
    -- If any required skill is NOT in the developer's skill list, block the update.
    IF EXISTS (
      SELECT 1
      FROM   task_skills ts
      WHERE  ts.task_id = NEW.id
        AND  ts.skill_id NOT IN (
               SELECT ds.skill_id
               FROM   developer_skills ds
               WHERE  ds.developer_id = NEW.developer_id
             )
    ) THEN
      RAISE EXCEPTION
        'Developer % does not have all skills required by task %.',
        NEW.developer_id, NEW.id;
    END IF;

  END IF;
  RETURN NEW; -- allow the update to proceed
END;
$$;

-- Step 2: attach the function to the tasks table
-- BEFORE UPDATE OF developer_id: only fires when developer_id column changes
-- FOR EACH ROW: runs once per updated row
CREATE TRIGGER enforce_task_assignee_skills
  BEFORE UPDATE OF developer_id ON tasks
  FOR EACH ROW EXECUTE FUNCTION check_task_assignee_skills();
