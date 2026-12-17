# Phase 5 — Ordering + POS (handoff)

Branch: `dev/phase-2-website-cms` (not merged to main).

## Implemented
- **Customer cart/checkout** (`/cart`, `/checkout`, `/orders/[number]`): add-to-cart from dish page
  with variant/add-ons/notes, qty/remove/clear, header cart count; checkout for dine-in (table),
  pickup (ASAP or scheduled slot with capacity), delivery (zone fee/minimum/address); guest
  checkout setting; coupon validation; transparent subtotal/discount/tax/service/delivery/total
  via live server quote; order confirmation reference + tracking by reference+phone; reorder.
  Orders start **UNPAID** — manual/test payment modes only, never marked paid online.
- **Server order engine** (`src/lib/orders.ts`, `src/server/orders.ts`): revalidates availability,
  service, opening hours (website), variant/add-on rules, coupon (expiry/min/max/usage/per-customer/
  service), delivery minimum, pickup slot capacity; item+option **price snapshots**; decimal money;
  transactions; idempotency key; audit logs; controlled per-service status workflow.
- **Admin orders** (`/admin/orders`, detail, receipt): filter/search, accept/status flow, cancel/void
  with reason, add items, manual discount (permission), transfer table, split by items/amount,
  combine bills, partial/split payments, refunds (permission + reason + audit), receipt print +
  reprint audit count, status history.
- **POS** (`/admin/pos`): category/search dish grid with images, variant/add-on selection, qty/notes,
  service+table/zone, walk-in/customer, coupon + permission-gated discount, draft/open ticket,
  send order, order+pay (cash/card/bank/manual, partial amounts).
- **Cash register**: open shift with float, cash in/out with reason, cash sales/refunds auto-posted
  from payments, expected vs counted, variance, close blocked over threshold without finance-manager
  approval, shift summary + recent closed shifts.
- **Service settings** (`/admin/settings`): dine-in/pickup/delivery toggles, guest checkout, tax %,
  dine-in service charge %, pickup prep/slot/capacity/instructions, delivery minimum/estimate/
  instructions, acceptance mode, payment mode, register variance threshold; delivery-zone CRUD.
- **RBAC**: added `register.view`/`register.manage`; manager gains refund+register, cashier gains
  cancel/discount/register. All actions server-checked with Zod validation.

## Data
Migration `20261217180310_phase5_ordering_pos`: `service_settings`, `delivery_zones`, `customers`,
`orders`, `order_items`, `order_item_options`, `order_status_history`, `payments`,
`cash_register_shifts`, `cash_movements` + 8 enums; promotion gains min/max/usage/per-customer/
service restrictions. Seed: settings (5% tax, 5% dine-in service), 2 demo zones, demo order
`MG-DEMO-001`.

## Tests (exact)
- Typecheck ✅ · Lint ✅ 0 errors (1 pre-existing config warning) · **42/42 tests** (9 files):
  new unit (totals/coupon/transitions/payment-status/register math) + integration (snapshot immunity,
  DEMO10 + partial payment + refund rules, delivery workflow, below-minimum/unavailable/closed-service
  rejection, split/combine totals, register variance threshold/close).
- Production build ✅ (cart/checkout/orders/POS/settings/receipt + order APIs).
- Live: `/`, `/menu`, `/cart`, `/checkout`, `/orders/MG-DEMO-001` 200; admin orders/POS/settings
  307 unauthenticated, 200 after login; quote API returned exact totals with coupon; tracking API OK.

## Known issues / honest limits
- No live payment gateway (manual/test per spec for local dev); kitchen display is Phase 6,
  stock deduction Phase 7, customer accounts/loyalty Phase 10.
- Website dine-in ordering picks a table from the list; QR table ordering not yet.
- Binary images still cannot snapshot-push via the GitHub connector (text/code only).

## Next
Phase 6 — Kitchen Display System.
