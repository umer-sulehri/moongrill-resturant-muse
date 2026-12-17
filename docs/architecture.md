# Architecture — Moon Grill RMS

One Next.js (App Router, TypeScript) codebase serves the public website,
admin dashboard, POS/KDS, and the versioned API consumed by the Expo mobile
app. PostgreSQL via Prisma is the single source of truth.

- `src/app/(site)` public Grilli website (DB/CMS-driven, branch-aware)
- `src/app/admin` operational dashboard (server actions + RBAC)
- `src/app/api/v1` REST for checkout, reservations, account, mobile, health
- `src/server/*` domain services (orders, reservations, kitchen, inventory,
  recipes, purchasing, HR, finance, loyalty, notifications, branches) —
  business rules live here, never duplicated in UI/mobile
- `src/lib` auth/sessions, permissions, rate limiting, env validation, uploads
- `prisma/` schema (97 models), migrations, idempotent demo seeders
- `mobile/` Expo customer + staff app (Bearer token, SecureStore)
- `tests/` unit + integration + e2e critical journey (Vitest, real DB)

Key invariants: server recalculates all prices/totals; order items snapshot
name/price/options/cost; stock derives from movement ledger; reservations
and loyalty use advisory locks; payments never auto-verified; posted
financial records corrected by reversal only; branch scope enforced
server-side for Branch Managers; audit log on sensitive operations.
