# Moon Grill — Restaurant Management System

Production-minded RMS per `project.md`: customer website (Grilli theme), admin dashboard,
POS, kitchen, inventory, HR, finance — one PostgreSQL database, shared business logic.
**Current status: Phase 7 (inventory, recipes & purchasing) complete** on `dev/phase-2-website-cms` (not merged to main).
See `docs/phase-5-handoff.md` (earlier: `docs/phase-4-handoff.md`, `docs/phase-3-verification.md`, `docs/phase-2-handoff.md`, `docs/phase-1-plan.md`).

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

## Phase 2 — Public website + CMS
- **Public site (Grilli dark/gold, Forum + DM Sans, fully DB-driven):** `/` (hero slider,
  categories, about, featured dish, menu preview, testimonials, strengths, gallery, events,
  newsletter, reservation CTA), `/menu` (search + category filter, variants/add-ons, dietary/
  allergen/prep-time/service flags), `/about`, `/contact` (form stored to DB), `/reservation`
  (info + opening hours; online booking honestly deferred to Phase 4 — no fake booking).
  Newsletter sign-ups persist to the database. `sitemap.xml` + `robots.txt` included;
  admin/API excluded from indexing.
- **Admin CMS** (server-side permission checks; existing `website.view` / `website.publish` /
  `menu.view` / `menu.manage` permissions — no catalogue change): `/admin/website`
  (branding, contact, socials, SEO, opening hours, contact-message inbox, subscribers),
  `/admin/website/content` (hero slides, homepage sections, testimonials, gallery, events CRUD),
  `/admin/menu` (categories, dishes with price/availability/featured, variants & add-ons,
  promotions). Image fields accept a path or a validated local upload
  (`POST /api/v1/admin/upload`, JPG/PNG/WebP/GIF ≤ 5 MB → `public/uploads/`, gitignored).
- **Data:** Prisma models `SiteSettings`, `OpeningHours`, `HeroSlide`, `HomepageSection`,
  `Testimonial`, `GalleryImage`, `EventPost`, `NewsletterSubscriber`, `ContactMessage`,
  `MenuCategory`, `MenuItem` (Decimal PKR price), `MenuVariant`, `AddOnGroup`/`AddOn`,
  `Promotion`. Seed adds clearly-labelled **demo** content (5 categories, 12 dishes, hero,
  testimonials, gallery, events, Mon–Sun hours, demo contact) — replace it in the CMS.
  Placeholder food images are generated locally in `public/assets/` (no hotlinks).
- Prisma CLI reads `.env`, Next.js reads `.env.local`: run DB commands with the env loaded,
  e.g. `set -a; . ./.env.local; set +a; npm run db:migrate`.

## Phases
1 Foundation ✅ · 2 Public website + CMS + menu ✅ · 3 Menu (advanced) ✅ · 4 Tables & reservations ✅ ·
5 Ordering & POS ✅ · 6 Kitchen (KDS) ✅ · 7 Inventory & purchasing ✅ · 8 Employees & HR ·
9 Finance & reports · 10 Customers & loyalty · 11 Mobile (Expo) · 12 QA & production.

## Branch ordering (Customer Website Ordering Flow)

Two seeded demo branches — **Moon Grill — Zafarwal** and **Moon Grill Family Restaurant —
Jassar/Narowal** — with branch-specific menu, prices, hours, delivery zones and payment
methods (COD / cash at restaurant / bank transfer / QR with receipt upload + staff
verification). Manage everything in Admin → Branches and Admin → Menu → Branch menu;
demo addresses/phones/prices/bank details **must be replaced with real ones before use**.
Payment receipts are stored privately in `uploads-private/` (gitignored) and served only
to authorized staff. Plan: `docs/branch-ordering-plan.md`, handoff:
`docs/branch-ordering-handoff.md`.
