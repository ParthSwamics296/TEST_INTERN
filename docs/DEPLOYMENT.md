# RCXOS — Production Deployment & Schema Evolution Guide

This document defines the official production deployment standards, zero-data-loss database schema evolution protocols, and backend modularity guidelines for **RCXOS**.

---

## 1. System Topology & Architecture

RCXOS is architected as a high-performance monorepo with strict domain separation:

```
                  ┌────────────────────────────────────────┐
                  │          Internet / Clients            │
                  └───────────────────┬────────────────────┘
                                      │ HTTPS (:443)
                  ┌───────────────────▼────────────────────┐
                  │     Reverse Proxy (Nginx / Caddy)      │
                  └───┬───────────────────────────────┬────┘
                      │                               │
         / (Web App)  │                               │ /api (REST API)
                      ▼                               ▼
       ┌─────────────────────────────┐  ┌─────────────────────────────┐
       │      @rcxos/web (Next.js)   │  │     @rcxos/api (NestJS)     │
       │    Port: 3000 (Internal)    │  │    Port: 3001 (Internal)    │
       └─────────────────────────────┘  └──────────────┬──────────────┘
                                                       │
                                                       │ Connection Pool (Port: 5432)
                                                       ▼
                                        ┌─────────────────────────────┐
                                        │    PostgreSQL 17 Database   │
                                        │ (Prisma ORM with Migrations)│
                                        └─────────────────────────────┘
```

---

## 2. Zero-Data-Loss Database Evolution Strategy

As RCXOS evolves with new business domains (CRM, HRM, Inventory, Invoicing, etc.), the database **must retain all historical business records** while seamlessly accepting new schema definitions.

### 2.1 The Cardinal Rules of Production Migrations

> [!CRITICAL]
> 1. **NEVER run `prisma db push` in production.** `db push` is for ephemeral prototyping only and will happily drop data or columns when schema mismatches occur.
> 2. **NEVER run `prisma migrate reset` in production.** This command completely drops and recreates the database, wiping all records.
> 3. **ALWAYS run `prisma migrate deploy` in production.** This command applies pending migration SQL files strictly in sequence, checking checksums against the `_prisma_migrations` audit table. It is non-destructive by design.

---

### 2.2 Forward & Backward Compatible Schema Evolution (Expand-and-Contract)

When adding or altering schema features, follow the **Expand-and-Contract** pattern to guarantee zero downtime and zero data loss:

#### A. Adding New Modules & Tables (Pure Addition)
Adding a new module (e.g. `InventoryItem`, `Invoice`, `Supplier`) is 100% additive:
- Existing queries, tables, and relationships are untouched.
- Create the models in `apps/api/prisma/schema.prisma`.
- Run `pnpm --filter @rcxos/api exec prisma migrate dev --name add_inventory_module` in development.
- The generated migration creates the new tables and indexes without altering existing data.

#### B. Adding New Columns to Existing Tables
- **Always make new fields optional** (`String?`, `Int?`, `DateTime?`) **OR give them a safe default** (`@default("ACTIVE")`, `@default(false)`).
- Never add a required column without a default value to a table with existing rows—PostgreSQL will reject the migration unless every existing row satisfies the constraint.

```prisma
// GOOD (Safe for existing rows):
model Lead {
  id          String   @id @default(uuid()) @db.Uuid
  name        String
  priority    String?  // Optional: existing records remain null
  score       Int      @default(0) // Default: existing records receive 0
}

// BAD (Fails if table has existing records):
model Lead {
  id          String   @id @default(uuid()) @db.Uuid
  name        String
  priority    String   // NOT NULL with no default will fail!
}
```

#### C. Renaming or Deprecating Columns (3-Phase Transition)
Never rename a column directly with `ALTER TABLE RENAME COLUMN` if live application instances are querying the old name:
1. **Phase 1 (Expand)**: Add the new column as nullable. Update code to write to both the old and new columns, but read from the old column.
2. **Phase 2 (Backfill)**: Run a SQL backfill script copying historical data:
   ```sql
   UPDATE "Lead" SET "newColumn" = "oldColumn" WHERE "newColumn" IS NULL;
   ```
3. **Phase 3 (Contract)**: Update code to read exclusively from the new column. Once verified, deploy a migration that drops or archives the old column.

#### D. Adding New Enum Values
PostgreSQL enums can be expanded with `ALTER TYPE ... ADD VALUE ...`. Never delete or rename enum values that are referenced by historical database records.

---

### 2.3 Automated Pre-Migration Database Backup

Always take an automated compressed snapshot prior to running migrations during deployment:

```bash
#!/usr/bin/env bash
set -e

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="/var/backups/rcxos"
mkdir -p "${BACKUP_DIR}"

echo "Creating pre-deployment database backup..."
pg_dump -h "${DB_HOST:-localhost}" \
        -p "${DB_PORT:-5432}" \
        -U "${DB_USER:-rcxos}" \
        -d "${DB_NAME:-rcxos}" \
        -F c -b -v \
        -f "${BACKUP_DIR}/rcxos_pre_deploy_${TIMESTAMP}.dump"

echo "Backup saved to: ${BACKUP_DIR}/rcxos_pre_deploy_${TIMESTAMP}.dump"
```

To restore from a backup in the event of an emergency:
```bash
pg_restore -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists "${BACKUP_DIR}/rcxos_pre_deploy_${TIMESTAMP}.dump"
```

---

## 3. Backend Architecture for Future Module Additions

The NestJS backend (`apps/api`) is structured for modular domain isolation. When adding a new business module (e.g. `billing`, `inventory`, `production`, `procurement`), follow this established pattern:

```
apps/api/src/
├── core / shared /
│   ├── prisma/             # Database access client & transaction manager
│   ├── auth/               # Session guards, token validation, permission checks
│   ├── accounts/           # UserAccount & Role administration
│   └── audit/              # Structured compliance audit logs
├── hrm/                    # Existing HRM & Employee register module
├── crm/                    # Existing CRM, Leads, Follow-ups module
└── [new-module]/           # NEW MODULE (e.g., inventory/)
    ├── inventory.module.ts
    ├── inventory.controller.ts
    ├── inventory.service.ts
    ├── inventory.service.spec.ts
    └── dto/
        ├── create-item.dto.ts
        └── list-items.dto.ts
```

### 3.1 Seamless Permission Registration for New Modules

RCXOS enforces RBAC via `PermissionsGuard`. When creating a new module:
1. Define new permission keys in the system permission catalog (e.g., `inventory.read`, `inventory.manage`, `inventory.audit`).
2. Add a seed/bootstrap migration step so that new permissions are inserted with `ON CONFLICT DO NOTHING`:
   ```sql
   INSERT INTO "Permission" ("id", "key", "description", "createdAt", "updatedAt")
   VALUES
     (gen_random_uuid(), 'inventory.read', 'View inventory items and stock levels', NOW(), NOW()),
     (gen_random_uuid(), 'inventory.manage', 'Create and adjust inventory stock', NOW(), NOW())
   ON CONFLICT ("key") DO NOTHING;
   ```
3. Attach guards to your new controller:
   ```typescript
   @Controller('inventory')
   @UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
   export class InventoryController {
     @Get()
     @RequirePermissions('inventory.read')
     list() { ... }
   }
   ```
4. **Existing roles remain unaffected**: Roles and user assignments continue functioning without breakage, and admins can immediately grant the new permissions to appropriate roles via `/admin/roles`.

---

## 4. Step-by-Step Production Deployment Procedure

### Step 1: Environment Variables Configuration

Create `/etc/rcxos/api.env` (or `apps/api/.env.production`):

```env
# Application
NODE_ENV=production
PORT=3001

# PostgreSQL Connection
DATABASE_URL=postgresql://rcxos_user:SECURE_DB_PASSWORD@127.0.0.1:5432/rcxos?schema=public&sslmode=prefer&connection_limit=20

# Security & CORS
SESSION_SECRET=GENERATE_64_CHAR_HEX_SECRET_FOR_SESSIONS
CORS_ORIGIN=https://rcxos.yourcompany.com
COOKIE_DOMAIN=.yourcompany.com
COOKIE_SECURE=true

# Storage / File Uploads
STORAGE_DRIVER=local
STORAGE_LOCAL_ROOT=/var/data/rcxos/storage
STORAGE_PUBLIC_URL=https://cdn.yourcompany.com
```

Create `/etc/rcxos/web.env` (or `apps/web/.env.production`):

```env
NODE_ENV=production
PORT=3000
NEXT_PUBLIC_API_URL=https://rcxos.yourcompany.com/api
NEXT_PUBLIC_CDN_URL=https://cdn.yourcompany.com
```

---

### Step 2: Build & Deployment Commands

Execute the deployment sequence on your production server:

```bash
#!/usr/bin/env bash
set -e

echo "=== 1. Pulling latest code ==="
git pull origin main

echo "=== 2. Installing dependencies ==="
pnpm install --frozen-lockfile

echo "=== 3. Taking pre-deployment DB backup ==="
./scripts/backup-db.sh

echo "=== 4. Applying database migrations (non-destructive) ==="
pnpm --filter @rcxos/api exec prisma migrate deploy

echo "=== 5. Compiling API backend ==="
pnpm --filter @rcxos/api build

echo "=== 6. Compiling Web frontend ==="
pnpm --filter @rcxos/web build

echo "=== 7. Reloading application services ==="
# If using PM2:
pm2 reload rcxos-api --update-env
pm2 reload rcxos-web --update-env

# Or if using systemd:
# sudo systemctl restart rcxos-api
# sudo systemctl restart rcxos-web

echo "=== Deployment successfully completed! ==="
```

---

## 5. Process Management Setup (PM2 or Systemd)

### Option A: PM2 Process Manager (Recommended for Node.js / VPS)

Install PM2 globally:
```bash
npm install -g pm2
```

Create `ecosystem.config.cjs` in the repository root:

```javascript
module.exports = {
  apps: [
    {
      name: 'rcxos-api',
      cwd: './apps/api',
      script: 'dist/main.js',
      instances: 'max',       // Cluster mode across available CPU cores
      exec_mode: 'cluster',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
      max_memory_restart: '1G',
      listen_timeout: 10000,
      kill_timeout: 5000,
    },
    {
      name: 'rcxos-web',
      cwd: './apps/web',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000',
      instances: 2,
      exec_mode: 'cluster',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      max_memory_restart: '1G',
    },
  ],
};
```

Start and enable autostart on system boot:
```bash
pm2 start ecosystem.config.cjs --env production
pm2 save
pm2 startup
```

---

### Option B: Systemd Units (Standard Linux Daemon)

#### API Service: `/etc/systemd/system/rcxos-api.service`
```ini
[Unit]
Description=RCXOS Backend API
After=network.target postgresql.service

[Service]
Type=simple
User=rcxos
WorkingDirectory=/var/www/rcxos/apps/api
EnvironmentFile=/etc/rcxos/api.env
ExecStart=/usr/bin/node dist/main.js
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

#### Web Service: `/etc/systemd/system/rcxos-web.service`
```ini
[Unit]
Description=RCXOS Web Frontend
After=network.target rcxos-api.service

[Service]
Type=simple
User=rcxos
WorkingDirectory=/var/www/rcxos/apps/web
EnvironmentFile=/etc/rcxos/web.env
ExecStart=/usr/bin/pnpm start -p 3000
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

Enable and start services:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now rcxos-api rcxos-web
```

---

## 6. Nginx Reverse Proxy & SSL Configuration

Create `/etc/nginx/sites-available/rcxos.conf`:

```nginx
# Rate Limiting Zones
limit_req_zone $binary_remote_addr zone=api_limit:10m rate=30r/s;
limit_req_zone $binary_remote_addr zone=auth_limit:10m rate=5r/s;

# Redirect HTTP to HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name rcxos.yourcompany.com;
    return 301 https://$host$request_uri;
}

# Main Application HTTPS
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name rcxos.yourcompany.com;

    # SSL Certificates (Certbot / Let's Encrypt)
    ssl_certificate /etc/letsencrypt/live/rcxos.yourcompany.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/rcxos.yourcompany.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # Security Headers
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Maximum file upload size (documents/images)
    client_max_body_size 50M;

    # 1. API Route -> NestJS backend (:3001)
    location /api/ {
        limit_req zone=api_limit burst=50 nodelay;

        proxy_pass http://127.0.0.1:3001/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Timeout settings
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Strict rate-limiting for login endpoint
    location /api/auth/login {
        limit_req zone=auth_limit burst=10 nodelay;

        proxy_pass http://127.0.0.1:3001/auth/login;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # 2. Frontend Web App -> Next.js (:3000)
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Static assets caching
    location /_next/static/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_cache_valid 200 365d;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
```

---

## 7. Production Health Checks & Verification

After any deployment, verify the system status before closing maintenance:

```bash
# 1. API Health Check
curl -I http://127.0.0.1:3001/api/crm/sources

# 2. Web UI Health Check
curl -I http://127.0.0.1:3000

# 3. Check Prisma Migration Status
pnpm --filter @rcxos/api exec prisma migrate status

# 4. Check Database Connection Pool
psql -U rcxos -d rcxos -c "SELECT count(*) FROM pg_stat_activity WHERE datname='rcxos';"

# 5. Check Service Logs
pm2 logs --lines 50
```

---

## 8. Rollback Protocol

If a release fails post-deployment verification:

1. **Code Rollback**:
   ```bash
   git reset --hard PREVIOUS_STABLE_COMMIT_HASH
   pnpm build
   pm2 reload all
   ```
2. **Database Rollback** (if a migration caused an issue):
   - Because all migrations follow the **additive / expand** rule, code rollbacks generally do NOT require database rollbacks (new columns remain ignored by previous code).
   - If a destructive emergency rollback is mandatory, restore the snapshot taken in Step 3:
     ```bash
     pg_restore -h localhost -U rcxos -d rcxos --clean /var/backups/rcxos/rcxos_pre_deploy_TIMESTAMP.dump
     ```
