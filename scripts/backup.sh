#!/usr/bin/env bash
# Backup PostgreSQL (custom format, compressed). Usage: DATABASE_URL=... scripts/backup.sh [outdir]
set -euo pipefail
: "${DATABASE_URL:?set DATABASE_URL}"
OUT="${1:-backups}"; mkdir -p "$OUT"
FILE="$OUT/moongrill-$(date +%Y%m%d-%H%M%S).dump"
# Prisma URLs carry ?schema=public which pg_dump rejects — strip query string.
CLEAN_URL="${DATABASE_URL%%\?*}"
pg_dump --format=custom --no-owner --dbname="$CLEAN_URL" --file="$FILE"
echo "Backup written: $FILE ($(du -h "$FILE" | cut -f1))"
echo "Also back up public/uploads and uploads-private (receipts) with your file backup."
