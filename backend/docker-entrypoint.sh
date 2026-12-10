#!/bin/sh
# Runs every time the backend container starts.
# set -e: stop at the first failing command (don't start the API on a broken database).
set -e

# 1. Apply any migrations not yet applied (never drops data, unlike `migrate reset`)
npx prisma migrate deploy

# 2. Seed the skills and the 4 developers. Safe to repeat: the seed uses upsert /
#    "skip if exists", so restarting the container never creates duplicates.
npx prisma db seed

# 3. Start the API. `exec` REPLACES this shell with node, so node becomes the main
#    process and receives Docker's stop signal directly (clean, fast shutdown).
#    --enable-source-maps: stack traces in the log point at src/*.ts lines (via the
#    .js.map files tsc writes next to dist/*.js) instead of the compiled JavaScript.
exec node --enable-source-maps dist/index.js
