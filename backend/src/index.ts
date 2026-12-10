// dotenv/config must be imported FIRST — before anything else.
// It reads the .env file and loads values into process.env.
// If anything else runs before this, it may try to read process.env
// variables that are not loaded yet and get undefined.
import 'dotenv/config';

import app from './app';
import prisma from './lib/prisma';
import { resumePendingInference } from './services/tasks';

// process.env values are always strings, so we wrap in Number().
// || 3001 is the fallback if PORT is not set in the environment.
const PORT = Number(process.env.PORT) || 3001;

const server = app.listen(PORT, () => {
  console.log(`Backend listening on port ${PORT}`);

  // Tasks left 'identifying' by a previous run (the server stopped mid-job) get
  // their skill identification started again. Done here, not in app.ts, so the
  // tests (which import app without starting the server) control when it runs.
  resumePendingInference()
    .then((count) => {
      if (count > 0) console.log(`[LLM] Resumed skill identification for ${count} task(s)`);
    })
    .catch((err) => console.error('[LLM] Could not resume pending skill identification:', err));
});

// Graceful shutdown. `docker stop` sends SIGTERM (Ctrl-C in a terminal sends SIGINT).
// In a container node runs as PID 1, and Linux gives PID 1 NO default reaction to signals:
// without this handler SIGTERM is ignored and Docker has to force-kill the process.
function shutdown(signal: string) {
  console.log(`${signal} received, shutting down...`);

  // Safety net: if something hangs (e.g. a request that never finishes), exit anyway.
  // unref() = this timer alone doesn't keep the process alive.
  setTimeout(() => {
    console.error('Shutdown took too long, forcing exit');
    process.exit(1);
  }, 8000).unref();

  // Stop accepting new connections; the callback runs once in-flight requests are done.
  // Background skill identification that gets cut off is restarted on the next start
  // (resumePendingInference above).
  server.close(async () => {
    await prisma.$disconnect();
    console.log('Shutdown complete');
    process.exit(0);
  });
  // Idle keep-alive connections would otherwise hold server.close() open until they time out.
  server.closeIdleConnections();
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
