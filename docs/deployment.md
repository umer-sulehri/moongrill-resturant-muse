# Deployment Guide

No production deploy has been performed — this is the runbook for Umer.

## Option A — VPS with Docker (recommended, full control)
1. Server: Ubuntu, Docker + Compose, domain pointing at the server.
2. Clone repo, checkout the release branch, `cp .env.example .env`.
3. Set strong `POSTGRES_PASSWORD`, `AUTH_SECRET` (32+ chars),
   `NEXT_PUBLIC_APP_URL=https://your-domain`.
4. `docker compose -f docker-compose.prod.yml up -d --build`
5. `docker compose -f docker-compose.prod.yml run --rm app npx prisma migrate deploy`
6. Do NOT run the demo seed in production. Create the real Super Admin via a
   one-off script/seed with real credentials, then remove it.
7. Put Caddy/Nginx in front for HTTPS (Caddy: `reverse_proxy localhost:3000`).
8. Verify `https://your-domain/api/health` → `{"status":"ok"}`.
9. Schedule `scripts/backup.sh` daily (cron) + off-server copy; test restore.

## Option B — Vercel + managed PostgreSQL (Neon/Supabase/Railway)
1. Create managed Postgres; set `DATABASE_URL` (pooled) in Vercel env.
2. Set `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`; deploy from GitHub branch.
3. Run `npx prisma migrate deploy` against the production DB from CI/local.
4. Caveat: local file uploads/receipts are ephemeral on Vercel — move
   `public/uploads` + `uploads-private` to object storage (S3/R2) first,
   or choose the VPS option. In-memory rate limits are per-instance there.

## Mobile release
`cd mobile`, set production `EXPO_PUBLIC_API_URL` in `eas.json`, then
`eas build --profile production` (needs Umer's Expo/Apple/Google accounts).

## Operations
Health: `/api/health`. Logs: container stdout (no secrets logged).
Backups: `scripts/backup.sh` / `scripts/restore.sh` + uploads folders.
Updates: pull, build, `migrate deploy`, restart; never force-push.
