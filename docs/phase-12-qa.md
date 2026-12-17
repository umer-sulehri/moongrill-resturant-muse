# Phase 12 — QA & Requirement Traceability

Method: spec (`project.md`) sections checked against code, schema, and the
automated suite. Status: ✅ implemented+tested · 🟡 partial · ❌ missing.
Verified 2026-12-18 on branch `dev/phase-2-website-cms`.

## Traceability by spec area
| Spec | Area | Status | Evidence / notes |
|---|---|---|---|
| §2 | Grilli design tokens, dark/gold, Forum/DM Sans | ✅ | Recreated from tokens (no original theme assets in repo); official logo integrated |
| §3 | Modular Next.js, services separated, transactions, Decimal money, UTC | ✅ | `src/server/*`, Prisma transactions, advisory locks |
| §4 | Local dev, .env.example, seed, local uploads | ✅ | Clean migrate+seed re-verified Phase 12 (98 tables) |
| §5 | RBAC roles + granular permissions, server-enforced | ✅ | Permission catalogue, deny-wins overrides, branch scope |
| §6 | Public website, menu browsing, cart/checkout, account | ✅ | Branch-aware; guest + registered checkout |
| §7 | CMS branding/homepage/pages/SEO | 🟡 | Branding/sections/SEO ✅; draft/preview/scheduled publishing not built; custom static pages partial |
| §8 | Menu categories/dishes/variants/add-ons/service rules | ✅ | Phase 3 verification doc; branch overrides added later |
| §9 | Dine-in/pickup/delivery config, hours, exceptions | 🟡 | Service/branch hours ✅; holiday/special-hours exceptions partial |
| §10 | Floors/tables/floor plan/states/operations | ✅ | Drag-drop plan, merge/split, sessions, cleaning |
| §11 | Reservations, availability, anti-double-booking, calendar | ✅ | Serializable tx + advisory lock; waitlist ❌ |
| §12 | Orders channels/types/statuses/operations | ✅ | Snapshots, split/combine, refunds, receipts |
| §13 | POS + cash register | ✅ | Drafts, discounts, variance approval |
| §14 | Kitchen display, stations, item statuses | ✅ | Polling (not websockets) |
| §15 | Inventory, movements, alerts, counts, wastage | ✅ | Ledger-derived stock, FEFO |
| §16 | Recipes, costing, auto-consumption | ✅ | Idempotent, configurable deduction point |
| §17 | Suppliers, POs, receiving, invoices | ✅ | Partial receiving, outstanding enforcement |
| §18 | Finance accounts/ledger/expenses/P&L | ✅ | Reversal corrections, no silent deletion |
| §19 | Employees, attendance, leave, payroll | ✅ | Paid payroll immutable |
| §20 | Customers, loyalty, feedback | ✅ | Ledger loyalty, tiers, expiry, moderation |
| §21 | Delivery zones/fees/status | 🟡 | Zones/fees/dispatch status ✅; driver assignment/performance report basic; no live GPS (out of scope §35) |
| §22 | Promotions/coupons/BOGO/banners/newsletter | ✅ | Server-calculated; customer-segment targeting ❌ |
| §23 | Reports (28 listed) | ✅ | 33 reports, filters, CSV, definitions |
| §24 | Knowledge base | ❌ | Not implemented — internal SOPs still external. Recommended post-launch |
| §25 | Notifications templates/log/retry | 🟡 | Console provider only; real email/WhatsApp/push need providers |
| §26 | Security/privacy/audit | ✅ | See security review below; MFA ❌ (spec: later phase) |
| §27 | Versioned API, OpenAPI, idempotency, correlation IDs | 🟡 | `/api/v1` + OpenAPI summary + x-request-id (Phase 12); not every admin module has REST endpoints (server actions used) |
| §28 | Domain model/integrity | ✅ | 97 models, FKs, uniques, 105+ indexes, snapshots |
| §29 | Critical workflows | ✅ | E2E journey test Phase 12 + per-phase integration tests |
| §30 | Dashboard KPIs/charts/panels/filters | 🟡 | Real-data KPIs + sales chart ✅; full filter set/panels partial |
| §31 | Mobile customer + staff | 🟡 | Expo app built/exported; push ❌, store release pending Umer accounts |
| §32 | Testing strategy, 20 critical scenarios | ✅ | 116 tests; scenarios mapped below |
| §34 | Performance/a11y/maintainability | 🟡 | See below; formal load test not run |
| §35 | Out-of-scope respected | ✅ | No fake GPS/gateway/WhatsApp claims |

## §32.2 critical scenarios → coverage
1 browse/prices ✅ menu tests · 2 price edit reflects ✅ CMS test · 3 unavailable
rejected ✅ · 4 pickup ✅ · 5 delivery zone ✅ · 6 book table ✅ · 7 concurrent
double-book ✅ · 8 manual reservation ✅ · 9 POS dine-in ✅ · 10 kitchen tickets
✅ · 11 prep status ✅ · 12 consumption once ✅ · 13 no double deduction ✅ ·
14 purchase receipt ✅ · 15 wastage+reports ✅ · 16 payment/refund reconcile ✅ ·
17 unauthorized blocked ✅ · 18 payroll restricted ✅ · 19 CMS publish ✅ ·
20 clean install/migrate/seed ✅ (Phase 12 scratch DB).

## Security review (Phase 12)
Fixed: security headers + CSP + HSTS (prod), `x-powered-by` removed;
magic-byte upload sniffing (admin images + payment receipts; spoofed PNG
rejected, tested); rate limits on contact/newsletter/feedback/orders/
reservations/receipt/register/forgot-password (login already throttled);
fail-fast env validation in production; API `x-request-id` + `no-store`;
error/not-found pages (no stack traces); health endpoint without secrets.
Already sound: bcrypt hashing, hashed revocable session tokens, httpOnly/
SameSite cookies (Secure in prod), server RBAC + branch scope, Zod validation,
parameterised queries (only advisory-lock raw SQL, parameterised), no
`dangerouslySetInnerHTML`, receipts private + staff-only route, audit logs,
secrets scan of tracked files clean (only documented dev defaults).
Remaining: in-memory rate limits are per-instance (Redis for scale-out);
CSP uses `unsafe-inline` (Next.js requirement without nonce pipeline);
`npm audit` could not run (registry policy 403 in this VM) — run in CI;
MFA not implemented; least-privilege DB user is a deployment task.

## Performance / responsive / accessibility
AVIF/WebP image formats, compression, immutable caching for `/assets`,
indexes audited (3 added Phase 12: customer order history, branch
reservations, item sales), pagination on admin lists, server components by
default. Responsive layouts verified via desktop/mobile screenshots
(Phase 10); focus-visible outlines + reduced-motion in global CSS; alt text
on CMS/gallery images; semantic landmarks. Not done: formal load test,
Lighthouse run in CI, full WCAG audit — recommended before public launch.

## Database integrity
Clean `migrate deploy` + seed from empty DB ✅ (98 tables, demo data);
backup (`scripts/backup.sh`) + restore verified into a fresh DB ✅;
FK/unique/index audit ✅; Prisma schema validates ✅.

## Known limitations (honest)
Knowledge base missing; notifications console-only; no live payment gateway
(manual/COD/bank/QR by design); binary images not on GitHub via connector
(local commits hold them — sync with normal git push/pull); demo branch/
payment/menu data must be replaced; mobile not store-released.
