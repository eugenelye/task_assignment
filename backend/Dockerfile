# ─── Backend image ────────────────────────────────────────────────────────────
# Multi-stage build: stage 1 compiles TypeScript, stage 2 is what actually runs.

# ── Stage 1: build ────────────────────────────────────────────────────────────
# node:22-alpine = Node.js 22 (current LTS) on Alpine Linux (a very small base image).
FROM node:22-alpine AS build
# Prisma's query engine needs OpenSSL; Alpine doesn't include it by default.
RUN apk add --no-cache openssl
WORKDIR /app

# Copy ONLY the package files first, then install. Docker caches each step ("layer"):
# as long as package*.json don't change, the slow `npm ci` is reused from cache
# even when the source code changes.
COPY package.json package-lock.json ./
# npm ci = clean install of the EXACT versions in package-lock.json (reproducible)
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY prisma ./prisma
COPY src ./src
# Generate the Prisma client FOR THIS PLATFORM (Linux/musl), not for the Mac it was written on
RUN npx prisma generate
# tsc → dist/ (plain JavaScript)
RUN npm run build

# ── Stage 2: runtime ──────────────────────────────────────────────────────────
FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
# Quiet logs: no "new npm version" notice, and no Prisma upgrade banner
# (we pin Prisma 6.12.0 on purpose — 6.13+ pulls in vulnerable dependencies).
ENV NPM_CONFIG_UPDATE_NOTIFIER=false PRISMA_HIDE_UPDATE_MESSAGE=1

# node_modules is copied WITH dev dependencies on purpose: the start script needs the
# Prisma CLI (migrate deploy) and tsx (runs prisma/seed.ts), which are devDependencies.
# Trade-off: a bigger image, in exchange for a self-contained "migrate + seed + start".
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY prisma ./prisma
COPY docker-entrypoint.sh ./

# Don't run as root: the official Node image has a built-in unprivileged user "node".
# If someone broke into the app, they would not be root inside the container.
USER node

EXPOSE 3001
# Docker marks the container "healthy" once /api/health answers (compose waits for this
# before starting the frontend). wget is built into Alpine.
HEALTHCHECK --interval=5s --timeout=3s --start-period=20s --retries=10 \
  CMD wget -qO- http://localhost:3001/api/health || exit 1

CMD ["sh", "./docker-entrypoint.sh"]
