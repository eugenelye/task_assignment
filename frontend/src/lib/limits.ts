// Size limits for one "Create task" request — the SAME numbers as the backend
// (backend/src/controllers/tasks.ts: MAX_TASKS_PER_REQUEST, MAX_DEPTH, MAX_TITLE_LENGTH).
// The backend is the authority (it answers 400 when a limit is broken); the form
// uses these to stop the user BEFORE they go over, like the other rules in the UI.
// If you change a number here, change it in the backend too.
export const MAX_TASKS_PER_REQUEST = 100; // the main task counts
export const MAX_DEPTH = 10;              // levels: the main task is level 1
export const MAX_TITLE_LENGTH = 200;      // characters, after trimming
