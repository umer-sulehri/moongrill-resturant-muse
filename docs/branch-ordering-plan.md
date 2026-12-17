# Customer Website Ordering Flow — Branch Ordering Plan

Branch: `dev/phase-2-website-cms` (no merge to main). Reuses Phase 2 CMS, Phase 3 menu
(categories/items/variants/add-on groups), Phase 4 tables/reservations, Phase 5 cart/checkout/
orders/POS, Phase 9 finance. No duplicate menu system; nothing hardcoded — all branch/menu/
payment content is DB rows editable in admin.

## Existing foundations reused
- `Branch` model (name/address/phone/isMain/isActive) — extended, not replaced.
- `MenuCategory`/`MenuItem`/`MenuVariant` (Full/Half portions)/`AddOnGroup`/`AddOn` with
  required/min/max rules, service prices, schedules, featured flags, images.
- Cart (localStorage), checkout quote API with server revalidation + idempotency, order
  snapshots, status workflow, tracking by number+phone, admin orders/POS, delivery zones.
- Auth/RBAC with granular permissions; audit log.

## Schema additions (one migration)
- `Branch`: slug, city, latitude/longitude, isAcceptingOrders, dineIn/pickup/delivery toggles,
  delivery fee/min/ETA, prep minutes, tax/service overrides, payment config (COD, cash at
  restaurant, bank transfer + account details, QR + image/label).
- `BranchOpeningHours` (per weekday), `BranchMenuCategory` (enabled/sort/featured),
  `BranchMenuItem` (enabled/published, price + compare-at overrides, featured, sort),
  `UserBranch` (branch-manager scope), `DeliveryZone.branchId`, `DiningTable.branchId`,
  `Reservation.branchId`.
- `AddOnGroup.menuItemId` becomes optional + `isReusable`; `AddOnGroupAssignment` attaches a
  reusable group (toppings/cheese/sauces/drinks) to many dishes. Product-specific groups unchanged.
- `Order`: branchId, paymentMethodChoice, paymentVerificationStatus
  (UNPAID/RECEIPT_SUBMITTED/PENDING_VERIFICATION/VERIFIED/REJECTED/REFUNDED), internalNotes,
  estimatedReadyAt. `PaymentReceipt`: private file metadata + token hash, amount, txn reference,
  review status/by/at — files stored outside public/, served only via staff-permission route.

## Behaviour
1. First visit: branch modal (Zafarwal / Jassar-Narowal seeded), manual choice, optional
   geolocation nearest (permission only, haversine), cookie + localStorage remember, header
   "change branch", open/closed/not-accepting status from branch hours + flag.
2. Selected branch drives menu query (branch-enabled categories/items, branch price overrides,
   featured), cart branch tag (switching branch warns + clears), checkout services/zones/tables/
   payment methods, order branch association. Server revalidates branch availability, service
   toggles, hours, item branch-enablement and branch price on quote + create.
3. Product page/modal: images, description, Full/Half variants, required/optional groups with
   limits, qty, instructions, live total (existing DishSelector, branch price aware).
4. Checkout: delivery/pickup/dine-in (table optional walk-in note or reservation), name+phone,
   address/area, pickup ETA, payment choice per branch config; bank/QR shows branch account/QR +
   exact amount, secure receipt upload (image/PDF ≤5MB, validated, private storage), optional
   txn reference → PENDING_VERIFICATION. COD/cash → UNPAID. Idempotency key per checkout attempt.
5. Confirmation: animated thank-you, unique order number, branch, summary/total, payment
   status, ETA, tracking link.
6. Admin: branches CRUD (details/hours/services/delivery/payment/users), menu branch assignment
   + branch price/availability/publish/featured, reusable add-on groups, orders filtered by
   branch + status incl. dispatched (OUT_FOR_DELIVERY) + payment verification queue
   (verify/reject with audit; verified creates Payment + finance ledger entry), internal notes,
   assign staff, print receipt, live refresh + new-order indicator.
7. Isolation: Super Admin/Owner all branches; Branch Manager (new role) and any user with
   UserBranch rows restricted to those branches — enforced in server services for orders,
   menu-branch edits and branch admin. Other existing roles unchanged.

## Seed (editable demo data, prices labelled demo)
Branches Moon Grill — Zafarwal and Moon Grill Family Restaurant — Jassar/Narowal; categories
Desi & Karahi, Steaks & Continental, Fast Food & Pizza, BBQ & Seafood, Sides,
Desserts & Drinks; example products from the brief with Full/Half variants where relevant;
reusable groups Extra Cheese / Sauces / Drinks / Toppings; a few branch-only items and branch
price differences to prove isolation; demo payment config clearly marked "DEMO — update in admin"
(no real account numbers).

## Tests
Branch menu isolation + branch price in quote; customization pricing + required-group rules;
cart persistence shape; delivery/pickup/dine-in order creation per branch; receipt upload
validation + verification flow; duplicate idempotency; admin branch visibility/permissions;
mobile-responsive basics (viewport/meta + responsive classes present, pages render).
Typecheck/lint/full tests/build/live checks. Commit + snapshot-push dev branch, verify SHA.
