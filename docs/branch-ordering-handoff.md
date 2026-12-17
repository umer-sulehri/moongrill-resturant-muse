# Customer Website Ordering Flow / Branch Ordering — Handoff

Branch: `dev/phase-2-website-cms` (not merged to main). Plan: `docs/branch-ordering-plan.md`.
Built incrementally on Phase 3 menu/CMS, Phase 4 tables, Phase 5 orders, Phase 9 finance —
no duplicate menu system, no hardcoded menu (all DB rows, admin-editable).

## Implemented
1. **Branch selection** — first-visit modal (mobile bottom-sheet) with Moon Grill — Zafarwal
   and Moon Grill Family Restaurant — Jassar/Narowal; manual select, optional
   "nearest branch" via browser geolocation permission + haversine, remembered in
   `mg_branch` cookie + localStorage, change anytime from header, open/closed/
   not-accepting status per branch hours; switching branch with a cart asks + clears cart.
2. **Branch menu** — categories/dishes enabled/published/available/featured per branch with
   branch price overrides; homepage featured + menu + dish page are branch-aware.
   Seeded demo categories (Desi & Karahi, Steaks & Continental, Fast Food & Pizza,
   BBQ & Seafood, Sides, Desserts & Drinks) and 20 demo products incl. Mutton Patyala
   Karahi Full/Half, Moon Special Chicken Karahi, Mushroom Steak, Alfredo Pasta, burgers,
   pizzas, BBQ platter, finger/tawa fish, Turkish Cheese Kunafa, coffee/desserts —
   prices clearly demo. Isolation proofs seeded (Tawa Fish Jassar-only, Mushroom Steak
   Zafarwal-only, burger branch price at Jassar).
3. **Product page** — gallery/description, Full/Half variants, required/optional add-on
   groups incl. reusable Toppings/Extra Cheese/Sauces/Drinks assigned to many dishes,
   quantity, special instructions, dynamic price, rule enforcement server-side.
4. **Persistent cart** — localStorage, branch-tagged, qty edit, remove, edit/re-customize
   link, continue shopping, itemized summary, server quote recalculation.
5. **Order types** — delivery (address/area/zone), pickup (branch + ETA), dine-in
   (table/reservation/optional walk-in); branch service toggles + open/accepting validated
   server-side; name + phone required.
6. **Branch payments** — COD, cash at restaurant, bank transfer, QR (admin-configured per
   branch); exact amount + account/QR shown at checkout; receipt upload validated
   (JPG/PNG/WebP/PDF ≤5 MB), stored privately in `uploads-private/` (gitignored),
   optional transaction reference, status Pending Verification; staff-only verify/reject
   (verify posts payment + finance ledger entry); receipt files served only via
   authenticated staff route with branch-scope check.
7. **Confirmation** — unique order number, branch association, animated thank-you
   (reduced-motion respected), summary/total/payment + verification status, ETA,
   tracking by number + phone with auto-refresh; idempotency key prevents duplicates.
8. **Admin** — Branches page (details/hours/services/delivery/payment config, staff
   assignment), Menu → Branch menu (per-branch category/dish enable/publish/available/
   featured/price/order), Orders branch + verification filters, dispatched label,
   order detail branch/payment/receipt verify-reject/internal notes/assign staff/print,
   live refresh indicator (15 s) on list + detail.
9. **Branch isolation** — independent menu/prices/hours/delivery/payment/orders;
   Super Admin/Owner all branches; Branch Manager (new role) only assigned branches,
   enforced in backend services + order detail + receipt route. Existing unassigned
   staff roles keep restaurant-wide access (documented decision).
10. Premium dark/gold responsive mobile-first customer UX throughout.

## Data
Migration `20261217190000_branch_ordering_flow`: branch config/payment columns,
`branch_opening_hours`, `branch_menu_categories`, `branch_menu_items`, `user_branches`,
`add_on_group_assignments`, `payment_receipts`, order branch/payment-verification fields,
reusable add-on groups. Permissions `branches.view/manage`, role `branch-manager`.
Seed `prisma/seed-branch-ordering.ts` (idempotent, demo-labelled). No new env vars.

## Verification (actual)
- Typecheck pass; lint 0 errors (1 pre-existing warning); production build pass.
- Tests **87/87, 19 files** (was 79): branch status/nearest/payment/receipt-validation
  unit; integration branch menu isolation + branch prices, Full/Half + add-on quote
  pricing, delivery/pickup/dine-in walk-in orders with branch, duplicate prevention,
  wrong-branch dish rejection, receipt upload validation + verification posts payment,
  branch-manager scoping. Test files now run sequentially (`fileParallelism: false`)
  because integration files share one DB and mutate global settings.
- Live: home contains both branches; branch-cookie menu shows Zafarwal dishes
  (Mushroom Steak present, Tawa Fish absent); checkout shows branch/status;
  admin branches/menu/orders 307 unauthenticated → 200 after login.

## Known limits / before real use
- Replace demo branch addresses, phones, prices, bank account/IBAN and QR image in
  Admin → Branches (seed values are clearly marked DEMO); add real food photos.
- Receipt attach happens after order creation; a failed attach surfaces an error and the
  order remains pending verification for staff follow-up.
- Cart customization edit goes via dish page re-customize (qty/remove inline).
- Binary images still cannot snapshot-push via GitHub connector; local commit holds them.
- Next original phase: Phase 10 customer management/loyalty/promotions/notifications.
