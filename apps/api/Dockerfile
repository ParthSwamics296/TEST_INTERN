# ─── Stage 1: Builder ───────────────────────────────────────────────
FROM node:22-alpine AS builder

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy workspace manifests first (better layer caching)
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/
COPY apps/api/prisma ./apps/api/prisma/

# Install all dependencies with persistent pnpm store cache
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# Copy full source
COPY apps/api ./apps/api/
COPY apps/web/public ./apps/web/public/
COPY apps/api/tsconfig.json ./apps/api/
COPY apps/api/nest-cli.json ./apps/api/

# Generate Prisma client
RUN pnpm --filter @rcxos/api exec prisma generate

# Build
RUN pnpm --filter @rcxos/api build

# ─── Stage 2: Production runner ─────────────────────────────────────
FROM node:22-alpine AS runner

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Only copy what's needed to run
COPY --from=builder /app/package.json ./
COPY --from=builder /app/pnpm-workspace.yaml ./
COPY --from=builder /app/pnpm-lock.yaml ./
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/api/dist ./apps/api/dist/
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma/
COPY --from=builder /app/apps/api/scripts ./apps/api/scripts/
COPY --from=builder /app/apps/web/public ./apps/web/public/

# Install production deps using shared pnpm store cache (reuses cached downloads)
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --prod

# Create uploads dir (mapped via volume in production)
RUN mkdir -p /var/data/rcxos/uploads

EXPOSE 3001

WORKDIR /app/apps/api

CMD ["node", "dist/main"]
