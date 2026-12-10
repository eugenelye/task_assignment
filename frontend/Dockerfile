# ─── Frontend image ───────────────────────────────────────────────────────────
# Stage 1 builds the static files with Node; stage 2 serves them with nginx.
# The final image contains NO Node.js and no source code — just HTML/CSS/JS + nginx.

# ── Stage 1: build ────────────────────────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app
# Package files first → `npm ci` is cached until dependencies change (see backend Dockerfile)
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# tsc --noEmit (type check) + vite build → /app/dist
RUN npm run build

# ── Stage 2: serve ────────────────────────────────────────────────────────────
# nginx = a fast, production-grade web server (the Vite dev server is for development only)
FROM nginx:1.28-alpine
# Our config replaces nginx's default site (SPA fallback + /api proxy, see nginx.conf)
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
# nginx's image already starts nginx by default (CMD ["nginx", "-g", "daemon off;"])
