# Ghost Pager 8282 — one container serves the API, the WebSocket and the static PWA.
# (Kiro run 012 wrote the first version; review fixes are logged in docs/KIRO_LOG.md.)

# Stage 1: build the client (Vite) and the server bundle (esbuild)
FROM node:22-alpine AS build
WORKDIR /app

# Dependency manifests first, for layer caching
COPY package.json package-lock.json ./
RUN npm ci

# Sources needed for the build
COPY app/ app/
COPY server/ server/
COPY shared/ shared/
COPY tsconfig*.json vite.config.ts ./
RUN npm run build

# Stage 2: runtime
FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=8080 \
    DB_PATH=/data/ghost.db \
    STATIC_DIR=dist/app
WORKDIR /app

# The server bundle keeps its dependencies external, so install production deps only
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY --from=build /app/dist ./dist

# SQLite lives on a volume owned by the unprivileged built-in user
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

# node:sqlite works fine for this app; hide its "experimental" startup warning
CMD ["node", "--disable-warning=ExperimentalWarning", "dist/server/main.js"]
