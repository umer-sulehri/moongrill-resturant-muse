#!/usr/bin/env bash
# Restore a backup.sh dump. DESTRUCTIVE: drops existing objects in target DB.
# Usage: DATABASE_URL=... scripts/restore.sh backups/moongrill-YYYYMMDD-HHMMSS.dump
set -euo pipefail
: "${DATABASE_URL:?set DATABASE_URL}"
FILE="${1:?usage: restore.sh <dump-file>}"
CLEAN_URL="${DATABASE_URL%%\?*}"
read -r -p "Restore $FILE into target database? This overwrites data. Type RESTORE: " ans
[ "$ans" = "RESTORE" ] || { echo "Aborted."; exit 1; }
pg_restore --clean --if-exists --no-owner --dbname="$CLEAN_URL" "$FILE"
echo "Restore complete. Run: npx prisma migrate deploy (to confirm schema), then restart the app."
