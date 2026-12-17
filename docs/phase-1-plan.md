# Moon Grill RMS — Findings & Phase 1 Plan (2026-12-17)

## Inspection findings
- GitHub repo `umer-sulehri/moongrill-resturant` cloned to `~/workspace/moongrill-resturant`: **empty repository** — no commits, no files, branch `main`, remote `origin` set correctly, no uncommitted changes to preserve.
- **No Grilli theme assets present** (no HTML/CSS/images/fonts in repo). Phase 2 needs the theme files from Umer, or we recreate the Grilli look (dark + gold, Forum/DM Sans) from the spec tokens in project.md §2.
- No existing code, dependencies, or incomplete functionality.
- VM: Node v24, npm 10; no pnpm/Docker/PostgreSQL initially — PostgreSQL installed via apt for local verification; npm used as package manager (pnpm optional for Umer locally).

## Recommended architecture (per project.md §3)
Modular monolith: Next.js App Router + TypeScript strict + Tailwind, Prisma + PostgreSQL,
server-side services in `src/server`, RBAC enforced server-side, versioned API `/api/v1/*`
for future Expo mobile apps. Custom DB-backed sessions (hashed tokens) instead of JWT-only,
so sessions are revocable and auditable.

## Phase-wise plan
1. Foundation (this phase): app, Prisma schema/migrations, auth, RBAC, admin shell, seeder, README.
2. Public website + CMS (Grilli) · 3. Menu · 4. Tables/reservations · 5. Ordering/POS ·
6. KDS · 7. Inventory/recipes/purchasing · 8. Employees/HR · 9. Finance/reports ·
10. Customers/loyalty · 11. Mobile (Expo) · 12. QA/production.
(Note: master-prompt phase numbering; project.md §33 groups slightly differently — same scope.)

## Blockers / decisions for Umer
- Grilli theme asset files (Phase 2) — upload or approve recreation from spec.
- GitHub write access: push depends on selecting this repo for the Muse GitHub App.
- Real restaurant details (address, phone, hours, menu, logo) for seed/CMS content — demo data used until provided.
- Currency/tax defaults (assumed PKR, configurable in settings).
