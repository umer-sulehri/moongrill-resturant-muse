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

## Option B — Vercel + Neon PostgreSQL (chosen)

Repo is pre-configured: `vercel.json` (build = `prisma generate && next build`),
`postinstall` runs `prisma generate`, schema uses `DATABASE_URL` (pooled) +
`DIRECT_URL` (direct, migrations).

1. **Neon** (neon.tech, sign in with GitHub): New Project `moongrill-rms`,
   region closest to Pakistan (e.g. Singapore). Copy two connection strings
   from the dashboard: **Pooled** (host contains `-pooler`) and **Direct**.
2. **Vercel** (vercel.com, sign in with GitHub): Add New → Project → import
   `umer-sulehri/moongrill-resturant`, branch `main`, framework Next.js
   (auto-detected; `vercel.json` supplies the build command).
3. **Environment variables** in Vercel (Production):
   - `DATABASE_URL` = Neon pooled string (+ `?sslmode=require&pgbouncer=true`)
   - `DIRECT_URL` = Neon direct string (+ `?sslmode=require`)
   - `AUTH_SECRET` = 32+ random chars (`openssl rand -base64 32`)
   - `NEXT_PUBLIC_APP_URL` = `https://<project>.vercel.app` (set after first
     deploy assigns the URL, then redeploy)
   - `PAYMENT_MODE=manual`, `EMAIL_PROVIDER=console` until providers exist.
4. **Deploy.** First deploy may succeed before migrations; the app needs the
   schema, so run migrations next, then redeploy/verify.
5. **Migrate** from a local checkout (never commit `.env.local`):
   ```bash
   DATABASE_URL='<pooled>' DIRECT_URL='<direct>' npx prisma migrate deploy
   ```
6. **Create the real Super Admin** (do NOT run the demo seed in production):
   ```bash
   DATABASE_URL='<pooled>' DIRECT_URL='<direct>' \
   ADMIN_EMAIL='you@example.com' ADMIN_PASSWORD='<strong 12+ chars>' \
   npm run admin:create
   ```
   Then sign in at `https://<project>.vercel.app/login` and add real
   branches, menu, prices, bank/QR details in Admin (see go-live checklist).
7. **Verify:** `/api/health` → `{"status":"ok"}`, homepage loads, admin login works.
8. **Custom domain (optional):** Vercel → Settings → Domains; update
   `NEXT_PUBLIC_APP_URL` and redeploy.

### Caveats on Vercel
- Local file uploads (`public/uploads`) and payment receipts
  (`uploads-private/`) are **ephemeral** on Vercel — lost on redeploy.
  Follow-up: move uploads to object storage (Cloudflare R2 / S3) before
  relying on receipt uploads in production.
- In-memory rate limits are per-instance on serverless.
- Neon free tier auto-suspends when idle; first request may be slow.

## Mobile release
`cd mobile`, set production `EXPO_PUBLIC_API_URL` in `eas.json`, then
`eas build --profile production` (needs Umer's Expo/Apple/Google accounts).

## Operations
Health: `/api/health`. Logs: container stdout (no secrets logged).
Backups: `scripts/backup.sh` / `scripts/restore.sh` + uploads folders.
Updates: pull, build, `migrate deploy`, restart; never force-push.
