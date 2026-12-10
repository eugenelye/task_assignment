import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import taskRoutes from './routes/tasks';
import developerRoutes from './routes/developers';
import skillRoutes from './routes/skills';

// Create the Express application
const app = express();

// ─── Middleware ───────────────────────────────────────────────────────────────
// Middleware runs on every request before it reaches your route handlers.

// cors(): adds Access-Control-Allow-* headers so a page on ANOTHER origin
// (scheme + host + port) is allowed to call this API from the browser.
// Our own frontend does not need it: it always calls the relative path /api on its
// own origin, and the Vite dev proxy / nginx in Docker forward that to this server.
// It is kept so the API can also be called from another origin (e.g. a separate dev
// server or an API tool in the browser). With no options it allows ANY origin, which
// is fine for this demo with no login; in production restrict it:
//   cors({ origin: ['https://my-frontend.example'] })
app.use(cors());

// express.json(): parses the raw JSON request body into a JavaScript object
// Without this, req.body would be undefined in POST/PUT handlers
app.use(express.json());

// ─── Health check ─────────────────────────────────────────────────────────────
// A simple endpoint that returns { status: 'ok' }
// Used by Docker to verify the server is running before starting the frontend
// _req means "I know this parameter exists but I am not using it"
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Routes ───────────────────────────────────────────────────────────────────
// Mount each router under its prefix.
// The router only sees the path AFTER the prefix —
// e.g. taskRoutes sees '/' and '/:id', not '/api/tasks' and '/api/tasks/:id'
app.use('/api/tasks',      taskRoutes);
app.use('/api/developers', developerRoutes);
app.use('/api/skills',     skillRoutes);

// ─── Not found (404) ─────────────────────────────────────────────────────────
// Reached only when no route above matched (and none answered). Without this,
// Express replies with its default HTML page "Cannot GET /api/nope"; this keeps
// every API response in the same JSON { error } shape.
// Registered after the routes and before the error handler.
app.use((req, res) => {
  res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
});

// ─── Error-handling middleware ────────────────────────────────────────────────
// Express recognises an error handler by its FOUR parameters (err, req, res, next).
// It runs when something before our controllers fails — e.g. express.json()
// cannot parse the body. Without this, Express's default handler replies with an
// HTML page containing the stack trace (internal details).
// It must be registered AFTER all routes.
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  // express.json() marks a body it could not parse with type 'entity.parse.failed'
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  console.error(`[API] Unhandled error on ${req.method} ${req.originalUrl}:`, err);
  res.status(500).json({ error: 'Internal server error' });
};
app.use(errorHandler);

export default app;
