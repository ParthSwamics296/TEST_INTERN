#!/bin/bash
set -e

BASE_DIR="/var/www/rcxapps/apps/ops.rcxlight.com"
RELEASES_DIR="$BASE_DIR/releases"
COMPOSE_PROJECT="opsrcxlightcom"

RELEASES=($(ls -1dt "$RELEASES_DIR"/*/ 2>/dev/null | sed 's:/*$::'))

if [ ${#RELEASES[@]} -lt 2 ]; then
  echo "❌ No previous release to revert to (only ${#RELEASES[@]} release(s) found)"
  exit 1
fi

PREVIOUS="${RELEASES[1]}"
echo "⏪ Reverting to: $(basename $PREVIOUS)"

# Stop current containers
echo "🐳 Stopping current containers..."
cd "$BASE_DIR/current"
docker compose -f docker-compose.prod.yml -p "$COMPOSE_PROJECT" down || true

# Switch symlink to previous release
echo "🔁 Switching symlink..."
cd "$BASE_DIR"
rm -f current
ln -s "$PREVIOUS" current

# Restart previous release containers
echo "🐳 Starting previous release..."
cd "$BASE_DIR/current"
docker compose -f docker-compose.prod.yml -p "$COMPOSE_PROJECT" up -d

echo "✅ Reverted to: $(basename $PREVIOUS)"
