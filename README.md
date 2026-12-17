# Moon Grill — Restaurant Management System

Production-minded RMS per `project.md`: customer website (Grilli theme), admin dashboard,
POS, kitchen, inventory, HR, finance — one PostgreSQL database, shared business logic.
**Current status: Phase 1 (Foundation) complete.** See `docs/phase-1-plan.md`.

## Stack
Next.js (App Router) + TypeScript strict + Tailwind CSS · Prisma ORM · PostgreSQL ·
DB-backed sessions + RBAC · Vitest. Mobile (React Native + Expo) is a later phase on `/api/v1`.

## Local setup
Prerequisites: Node.js 20+ (LTS), PostgreSQL 14+ running locally (or Docker for the DB only).

```bash
npm install                 # or: pnpm install
cp .env.example .env.local  # then edit DATABASE_URL + AUTH_SECRET
# Create the database once:  createdb moongrill_rms
# (or: docker compose up -d db)
npm run db:migrate          # apply Prisma migrations
npm run db:seed             # fictional demo data + dev Super Admin (rerunnable)
npm run dev                 # http://localhost:3000
```

### Development login (local only — change before any deployment)
- Email: `admin@moongrill.local` (or `SEED_ADMIN_EMAIL`)
- Password: value of `SEED_ADMIN_PASSWORD` in `.env.local` (default in `.env.example`: `ChangeMe123!`)

## Scripts
`dev` · `build` · `start` · `lint` · `typecheck` · `test` ·
`db:generate` · `db:migrate` · `db:deploy` · `db:seed` · `db:studio` · `db:reset` (drops + reseeds)

## Environment
See `.env.example` — placeholders only, never commit `.env.local`. Local uploads go to
`public/uploads/` (gitignored). Payments/email run in manual/console test modes locally;
no production credentials are required to run the app.

## Phases
1 Foundation ✅ · 2 Public website + CMS · 3 Menu · 4 Tables & reservations ·
5 Ordering & POS · 6 Kitchen (KDS) · 7 Inventory & purchasing · 8 Employees & HR ·
9 Finance & reports · 10 Customers & loyalty · 11 Mobile (Expo) · 12 QA & production.
