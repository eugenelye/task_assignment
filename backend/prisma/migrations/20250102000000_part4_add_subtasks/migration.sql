-- Part 4: Add subtask support
-- Adds parent_id to the tasks table using the adjacency list pattern.
-- A NULL parent_id means the task is top-level.
-- A non-null parent_id means the task is a subtask of the referenced task.

-- Add the parent_id column (nullable — existing tasks stay as top-level)
ALTER TABLE "tasks"
    ADD COLUMN "parent_id" INTEGER;

-- Foreign key: parent_id must reference a valid task id
-- ON DELETE CASCADE: deleting a parent task deletes all its subtasks too
ALTER TABLE "tasks"
    ADD CONSTRAINT "tasks_parent_id_fkey"
    FOREIGN KEY ("parent_id") REFERENCES "tasks"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Index: makes queries like "find all subtasks of task X" fast
-- Without this index, PostgreSQL would scan the entire tasks table
CREATE INDEX "tasks_parent_id_idx" ON "tasks"("parent_id");
