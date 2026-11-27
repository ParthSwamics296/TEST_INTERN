# RCXOS — Developer & Operations Guide

This guide covers local environment setup, container orchestration, database migrations, testing practices, and release verification for the **RCXOS** monorepo.

---

## 1. Local Environment Prerequisites

Ensure your workstation has the following tooling installed:
- **Operating System**: Windows 11 / macOS / Linux
- **Node.js**: `v20.x` or `v22.x` (LTS recommended)
- **pnpm**: `v10.30.3` (`npm install -g pnpm@10.30.3`)
- **Docker Desktop**: With Docker Compose enabled
- **Git**: Configured with line-ending normalization (`core.autocrlf = true` on Windows)

---

## 2. Infrastructure Containers

RCXOS includes a pre-configured `docker-compose.yml` defining required support services:

```bash
# Start PostgreSQL (Port 5434) and Nginx CDN (Port 8081)
docker compose up -d

# Verify containers are healthy
docker compose ps

# View container logs
docker compose logs -f
```

### Services Summary
| Service | Image | Local Port | Volume / Storage |
|---|---|---|---|
| `rcxos-postgres` | `postgres:17-alpine` | `5434` (mapped from 5432) | `rcxos_postgres_data` |
| `rcxos-cdn` | `nginx:alpine` | `8081` (mapped from 80) | `C:/RCXLight/RCXOS-data/public` |

---

## 3. Database Management & Prisma

All database models reside in [`apps/api/prisma/schema.prisma`](file:///c:/RCXLight/RCXOS/apps/api/prisma/schema.prisma).

### Common Database Commands

```bash
# 1. Apply all pending migrations to the local database
pnpm --filter @rcxos/api exec prisma migrate deploy

# 2. Create a new migration after editing schema.prisma
pnpm --filter @rcxos/api exec prisma migrate dev --name <migration_name>

# 3. Regenerate Prisma Client types
pnpm --filter @rcxos/api exec prisma generate

# 4. Open interactive Prisma Studio (Database GUI on http://localhost:5555)
pnpm --filter @rcxos/api exec prisma studio
```

---

## 4. Bootstrapping Root Administrator

To initialize a clean database with system roles, permissions, and the primary administrator (`RCX00000`):

```bash
pnpm --filter @rcxos/api run auth:bootstrap-admin
```

This interactive script:
1. Provisions all 13 system permissions.
2. Ensures the protected `System Administrator` role exists.
3. Prompts for a secure password (with hidden keystrokes).
4. Hashes the password using Argon2id and creates or updates `RCX00000`.

---

## 5. Development Servers

Run both servers concurrently during development:

```bash
# Terminal 1: API Backend (NestJS with Hot-Reload)
pnpm dev:api

# Terminal 2: Web Frontend (Next.js with Turbopack)
pnpm dev:web
```

- Web UI: [http://localhost:3000](http://localhost:3000)
- API Gateway: [http://localhost:3001/api](http://localhost:3001/api)
- Frontend Proxied API: [http://localhost:3000/api/backend](http://localhost:3000/api/backend)

---

## 6. Testing & Quality Assurance

The codebase employs automated testing for stability and regression detection:

```bash
# Run all unit and integration tests across the workspace
pnpm test

# Run API backend unit & integration tests only
pnpm --filter @rcxos/api test

# Run API End-to-End (E2E) tests
pnpm --filter @rcxos/api test:e2e

# Run test coverage report
pnpm --filter @rcxos/api test:cov

# Typecheck all TypeScript code
pnpm typecheck
```

---

## 7. Automated Release Verification

Before opening a pull request or deploying to staging, run the release verification runner:

```powershell
powershell -ExecutionPolicy Bypass -File ./scripts/verify-release.ps1
```

This script automatically executes 5 gates:
1. **Database Safety Check**: Validates that tests run against the dedicated `rcxos_test` database.
2. **Prisma Status Check**: Verifies migrations are current.
3. **Web Build**: Compiles `@rcxos/web` production bundle with Turbopack and TypeScript.
4. **API Build**: Compiles `@rcxos/api` production bundle with NestJS CLI.
5. **Test Suite**: Runs all unit, integration, and E2E test suites to 100% completion.

---

## 8. Troubleshooting FAQ

### Issue: "Could not connect to RCXOS. Check that the API is running."
- **Cause**: The NestJS API server on port 3001 is offline or PostgreSQL is unreachable.
- **Fix**: Check `docker compose ps` to ensure PostgreSQL is running, then run `pnpm dev:api`.

### Issue: "Temporary password expired"
- **Cause**: Plaintext temporary passwords expire after 5 minutes in the UI modal.
- **Fix**: Re-generate a temporary password or reset credentials via `/admin/accounts`.

### Issue: "Safety check failed: DATABASE_URL must target 'rcxos_test'"
- **Cause**: Running tests directly against the development database is prevented by `verify-release.ps1`.
- **Fix**: Ensure the test database `rcxos_test` is created on PostgreSQL port 5434.
