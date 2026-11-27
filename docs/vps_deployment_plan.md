# RCXOS — VPS Deployment Plan
## Replacing `ops.rcxlight.com` · Keeping `rcxlight.com` intact

> [!IMPORTANT]
> **Key Architecture Decision**: RCXOS runs via **Docker Compose** (not PM2) because your existing `postgres-db-1` container only listens on `rcxlight-network` — it has no host port binding. This is identical to how your other apps are structured.

---

## VPS Reality (from `docker ps`)

| Container | Image | Status | Keep? |
|---|---|---|---|
| `traefik` | `traefik:v2.11` | ✅ Running | **Yes** |
| `postgres-db-1` | `postgres:15-alpine` | ✅ Running (healthy) | **Yes — old projects only** |
| `postgre-backup-1` | `postgres:15-alpine` | ✅ Running | **Yes — old projects only** |
| `cdnrcxlightcom-cdn-1` | `nginx:alpine` | ✅ Running | **Yes** |
| `rcxlightcom-app-1` | `rcxlightcom-app` | ✅ Running | **Yes** |
| `opsrcxlightcom-app-1` | `opsrcxlightcom-app` | ✅ Running | **🔴 Stop & Remove** |
| `apircxlightcom-api-1` | `apircxlightcom-api` | ✅ Running | **🔴 Stop & Remove** |
| `rcxos-db` *(new)* | `postgres:17-alpine` | 🆕 To be started | **RCXOS dedicated DB** |
| `rcxos-db-backup` *(new)* | `postgres:17-alpine` | 🆕 To be started | **RCXOS backup sidecar** |

---

## Target Architecture

```
          Internet (HTTPS :443)
                  │
        ┌─────────▼──────────┐
        │    Traefik v2.11    │  existing container
        └──┬──────────────┬──┘
           │              │
  Host(`ops.rcxlight.com`)  Host(`ops.rcxlight.com`)
  + PathPrefix(`/api/`)      (catch-all, priority=1)
  priority=10
           │              │
    ┌──────▼──────┐  ┌────▼──────────┐
    │  rcxos-api  │  │  rcxos-web    │
    │  NestJS     │  │  Next.js      │
    │  :3001      │  │  :3000        │
    └──────┬──────┘  └───────────────┘
           │
     rcxlight-network
           │
    ┌──────▼──────────┐
    │  postgres-db-1  │  existing container
    │  DB: rcxos      │
    └─────────────────┘
```

---

## Files Created in This Repo

| File | Purpose |
|---|---|
| [`docker-compose.prod.yml`](file:///c:/RCXLight/RCXOS/docker-compose.prod.yml) | Production Compose with Traefik labels |
| [`apps/api/Dockerfile`](file:///c:/RCXLight/RCXOS/apps/api/Dockerfile) | Multi-stage NestJS build |
| [`apps/web/Dockerfile`](file:///c:/RCXLight/RCXOS/apps/web/Dockerfile) | Multi-stage Next.js standalone build |
| [`.dockerignore`](file:///c:/RCXLight/RCXOS/.dockerignore) | Excludes node_modules, .next, etc. |
| [`vps/deploy.sh`](file:///c:/RCXLight/RCXOS/vps/deploy.sh) | Deploy script (rcxapps pattern) |
| [`vps/revert.sh`](file:///c:/RCXLight/RCXOS/vps/revert.sh) | Revert to previous release |
| [`vps/postgres/docker-compose.yml`](file:///c:/RCXLight/RCXOS/vps/postgres/docker-compose.yml) | Dedicated Postgres 17 + backup sidecar |
| [`vps/postgres/.env.example`](file:///c:/RCXLight/RCXOS/vps/postgres/.env.example) | Postgres env template |
| [`vps/shared/.env.api.example`](file:///c:/RCXLight/RCXOS/vps/shared/.env.api.example) | API env template (DATABASE_URL → `rcxos-db`) |
| [`vps/shared/.env.web.example`](file:///c:/RCXLight/RCXOS/vps/shared/.env.web.example) | Web env template |

> [!WARNING]
> `next.config.ts` was updated with `output: 'standalone'` — required for the Docker build to produce a minimal server bundle.

---

## Execution Steps (copy-paste on VPS)

### Phase 0 — Pre-flight

```bash
# Confirm Traefik is healthy
docker ps | grep traefik

# Confirm network exists
docker network ls | grep rcxlight

# Confirm you can SSH-clone (or HTTPS for public repos)
git ls-remote https://github.com/rcxlight/rcxos.git HEAD
```

---

### Phase 1 — Create VPS Directory Structure

```bash
mkdir -p /var/www/rcxapps/apps/ops.rcxlight.com/releases
mkdir -p /var/www/rcxapps/apps/ops.rcxlight.com/shared
```

---

### Phase 1.5 — Start the Dedicated RCXOS Postgres 17

```bash
# Create the postgres directory on VPS
mkdir -p /var/www/rcxapps/services/rcxos-postgres
cd /var/www/rcxapps/services/rcxos-postgres

# Create the .env file (never commit this)
nano .env
```

Fill in (see [`vps/postgres/.env.example`](file:///c:/RCXLight/RCXOS/vps/postgres/.env.example)):
```env
POSTGRES_USER=rcxos
POSTGRES_PASSWORD=YOUR_STRONG_PASSWORD_HERE
POSTGRES_DB=rcxos
```

```bash
# Copy the compose file from the repo (after bootstrap clone below) or paste directly
cp /tmp/rcxos-bootstrap/vps/postgres/docker-compose.yml .

# Start Postgres 17 + backup sidecar
docker compose -p rcxospostgres up -d

# Verify it's healthy
docker ps | grep rcxos-db
# Should show: rcxos-db   postgres:17-alpine   Up X seconds (healthy)
```

> [!NOTE]
> The data volume `rcxos_postgres_data` is completely separate from the old `postgres-db-1`. No cross-contamination is possible.

---

### Phase 3 — Create Shared Env Files

```bash
# Copy the examples from the repo (after first deploy clones it), or create manually:
nano /var/www/rcxapps/apps/ops.rcxlight.com/shared/.env.api
```

Fill in (see [`vps/shared/.env.api.example`](file:///c:/RCXLight/RCXOS/vps/shared/.env.api.example)):
```env
NODE_ENV=production
PORT=3001
DATABASE_URL=postgresql://rcxos_prod:YOUR_STRONG_PASSWORD_HERE@postgres-db-1:5432/rcxos?schema=public&connection_limit=20
SESSION_SECRET=<64-char hex: openssl rand -hex 32>
API_KEY=<openssl rand -hex 24>
CORS_ORIGIN=https://ops.rcxlight.com
COOKIE_DOMAIN=.rcxlight.com
COOKIE_SECURE=true
EMPLOYEE_UPLOAD_DIR=/var/data/rcxos/uploads
EXPENSE_UPLOAD_DIR=/var/data/rcxos/uploads/expenses
```

```bash
nano /var/www/rcxapps/apps/ops.rcxlight.com/shared/.env.web
```

Fill in:
```env
NODE_ENV=production
PORT=3000
NEXT_PUBLIC_API_URL=https://ops.rcxlight.com
```

---

### Phase 4 — Stop & Remove Old ops.rcxlight.com App

```bash
# Find where old ops app lives
cd /var/www/rcxapps/apps/ops.rcxlight.com

# Stop the old container (name from docker ps: opsrcxlightcom-app-1)
docker stop opsrcxlightcom-app-1
docker rm opsrcxlightcom-app-1

# Or via compose (if you can find old docker-compose.yml):
# docker compose -p opsrcxlightcom down
```

> [!NOTE]
> `rcxlight.com` (`rcxlightcom-app-1`) is on a different router rule in Traefik — it will not be affected.

---

### Phase 5 — (Optional) Stop & Remove Old api.rcxlight.com

```bash
cd /var/www/rcxapps/apps/api.rcxlight.com/current
docker compose -p apircxlightcom down

# Clean up old releases (optional — can do later)
# rm -rf /var/www/rcxapps/apps/api.rcxlight.com/releases/*
```

---

### Phase 6 — Copy and Run the Deploy Script

```bash
# Put deploy.sh on VPS (copy from repo vps/ folder after first manual clone, or paste directly)
# Either: clone the repo manually once to grab the script
git clone --depth 1 https://github.com/rcxlight/rcxos.git /tmp/rcxos-bootstrap
cp /tmp/rcxos-bootstrap/vps/deploy.sh /var/www/rcxapps/apps/ops.rcxlight.com/deploy.sh
cp /tmp/rcxos-bootstrap/vps/revert.sh /var/www/rcxapps/apps/ops.rcxlight.com/revert.sh
chmod +x /var/www/rcxapps/apps/ops.rcxlight.com/deploy.sh
chmod +x /var/www/rcxapps/apps/ops.rcxlight.com/revert.sh
rm -rf /tmp/rcxos-bootstrap

# Run the deployment
bash /var/www/rcxapps/apps/ops.rcxlight.com/deploy.sh
```

---

### Phase 7 — Bootstrap Admin User (First Deploy Only)

```bash
# After deploy completes and containers are running:
docker exec -it rcxos-api node /app/scripts/bootstrap-admin.mjs
```

---

### Phase 8 — Verification

```bash
# Container status
docker ps | grep rcxos

# API health
curl -I https://ops.rcxlight.com/api/health

# Web
curl -I https://ops.rcxlight.com

# Logs
docker logs rcxos-api --tail 50
docker logs rcxos-web --tail 50

# Migration status (inside container)
docker exec rcxos-api npx prisma migrate status
```

---

## Subsequent Deployments

Every future deployment is just:

```bash
bash /var/www/rcxapps/apps/ops.rcxlight.com/deploy.sh
```

If something breaks, instant rollback:

```bash
bash /var/www/rcxapps/apps/ops.rcxlight.com/revert.sh
```

---

## One Remaining Setup Note

> [!NOTE]
> The **Prisma migration step in `deploy.sh`** currently uses a temporary `node:22-alpine` container to run `prisma migrate deploy`. This is slow (installs pnpm each time). A faster alternative: run migrations inside the `rcxos-api` container after it starts. Update `deploy.sh` step 6 if you prefer:
> ```bash
> # Faster: run migrations inside the already-built API container
> docker run --rm --network rcxlight-network \
>   --env-file "$SHARED_DIR/.env.api" \
>   rcxos-api npx prisma migrate deploy
> ```
> Or add an entrypoint script to the API Dockerfile that auto-runs migrations on startup.
