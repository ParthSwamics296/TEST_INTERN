#!/bin/bash
set -e

export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1

TIMESTAMP=$(date +"%Y-%m-%d-%H%M")
BASE_DIR="/var/www/rcxapps/apps/ops.rcxlight.com"
RELEASES_DIR="$BASE_DIR/releases"
SHARED_DIR="$BASE_DIR/shared"
NEW_RELEASE="$RELEASES_DIR/$TIMESTAMP"

REPO="git@github.com:rcxlight/rcxos.git"
COMPOSE_PROJECT="opsrcxlightcom"

echo "🚀 Starting RCXOS deployment: $TIMESTAMP"

# ─── 1. Clone fresh release ────────────────────────────────────────
mkdir -p "$NEW_RELEASE"
git clone --depth 1 -b master "$REPO" "$NEW_RELEASE"

# ─── 2. Link shared env files ──────────────────────────────────────
echo "🔗 Linking shared environment files..."
ln -sf "$SHARED_DIR/.env.api"  "$NEW_RELEASE/apps/api/.env"
ln -sf "$SHARED_DIR/.env.web"  "$NEW_RELEASE/apps/web/.env.local"

# ─── 3. Pre-deployment database backup ────────────────────────────
echo "💾 Taking pre-deployment database backup..."
mkdir -p /var/www/rcxapps/backups/postgres_backup/db-backups
BACKUP_FILE="/var/www/rcxapps/backups/postgres_backup/db-backups/rcxos_pre_deploy_${TIMESTAMP}.sql.gz"
docker exec rcxos-db pg_dump -U rcxos rcxos | gzip > "$BACKUP_FILE"
echo "   ✅ Backup saved: $BACKUP_FILE"


# ─── 4. Run Prisma migrations ─────────────────────────────────────
# Run migrations inside a temp container on rcxlight-network while existing containers remain live
echo "🧠 Applying database migrations..."
docker run --rm \
  --network rcxlight-network \
  --env-file "$SHARED_DIR/.env.api" \
  -v "$NEW_RELEASE:/app" \
  -v rcxos-pnpm-store:/root/.local/share/pnpm/store \
  -w /app/apps/api \
  node:22-alpine \
  sh -c "npm install -g pnpm && pnpm install --frozen-lockfile && npx prisma migrate deploy"

# ─── 5. Build new Docker images while old release is live ────────
# Note: Existing containers remain UP and serving live traffic during build!
echo "🐳 Building Docker images in background while previous release is live..."
cd "$NEW_RELEASE"
docker compose -f docker-compose.prod.yml -p "$COMPOSE_PROJECT" build

# ─── 6. Atomically switch current symlink ─────────────────────────
echo "🔁 Switching current release symlink..."
cd "$BASE_DIR"
ln -sfn "$NEW_RELEASE" current

# ─── 7. Seamlessly launch new containers (zero downtime) ──────────
# docker compose up -d performs an in-place container recreate without taking down the stack
echo "🚀 Seamlessly recreating containers with zero downtime..."
cd "$BASE_DIR/current"
docker compose -f docker-compose.prod.yml -p "$COMPOSE_PROJECT" up -d --remove-orphans

# ─── 8. Health checks with retry polling ──────────────────────────
echo "🔍 Waiting for services to be healthy..."
HEALTHY=false
for i in {1..12}; do
  if docker exec rcxos-api wget -qO- http://127.0.0.1:3001/api/health > /dev/null 2>&1; then
    echo "   ✅ API is healthy"
    HEALTHY=true
    break
  fi
  sleep 2
done

if [ "$HEALTHY" = false ]; then
  echo "   ⚠️  API health check failed — check logs: docker logs rcxos-api"
  echo "   To rollback, run: bash $BASE_DIR/revert.sh"
  exit 1
fi

# ─── 9. Clean old releases (keep last 3) ──────────────────────────
echo "🧹 Cleaning old releases..."
cd "$RELEASES_DIR"
RELEASES=($(ls -1dt */ | sed 's:/*$::'))
COUNT=0
for RELEASE in "${RELEASES[@]}"; do
  COUNT=$((COUNT+1))
  if [ $COUNT -gt 3 ]; then
    echo "🗑  Removing old release: $RELEASE"
    rm -rf "$RELEASE"
  fi
done

echo "✅ RCXOS deployment successful: $TIMESTAMP"
echo "   🌐 https://ops.rcxlight.com"
