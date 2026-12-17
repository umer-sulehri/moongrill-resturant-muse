# Phase 7 — Inventory, Recipes & Purchasing (project.md §15–§17)

Branch `dev/phase-2-website-cms` (not merged to main).

## Implemented
- **Catalog (§15.1/15.2):** `/admin/inventory` — ingredients/raw/beverages/packaging/cleaning/other,
  code/category, purchase + consumption units with controlled conversions (fixed KG↔G, L↔ML;
  item conversion factor for PACK/BOTTLE/CARTON/PIECE; unconvertible pairs rejected), min stock,
  reorder quantity, weighted-average + last-purchase cost, preferred supplier, expiry flag, active.
  Search/type filter/pagination. Delete with ledger history deactivates instead.
- **Movement ledger (§15.3):** append-only `stock_movements`; current stock is always
  SUM(movements) — no direct stock editing anywhere. Types: opening, purchase receipt, sale
  consumption, wastage, damage, supplier/customer return, adjustment, count reconciliation,
  cancellation return, transfer (reserved). Batch/expiry, actor, reason, reference, unit/total
  cost, idempotency keys. Inbound creates FEFO batches + weighted-average cost; outbound
  allocates earliest-expiry first; shortfall still records (stock can go negative and alerts).
- **Alerts (§15.4):** out-of-stock, low stock, expiring soon, expired batch, unusual 7-day
  wastage, reorder suggestions with suggested quantity — thresholds configurable in settings.
- **Counts (§15.5):** `/admin/inventory/counts` — session snapshots expected stock, counted
  quantities, variance, approval posts `COUNT_RECONCILIATION` movements; reject posts nothing;
  history preserved.
- **Wastage (§15.6):** item/qty/reason (expired/damaged/over-prepared/spoiled/spillage/other)/
  optional image path/notes, estimated cost from average cost; above the configurable PKR
  threshold it waits for approval before deducting.
- **Recipes (§16.1/16.2):** `/admin/inventory/recipes` — versioned per dish (one active version),
  sub-recipes (cycle-guarded), yield, prep instructions/time, packaging cost, variant/add-on
  ingredient rules. Costing: ingredient + packaging, cost/serving, margin, food-cost % at
  weighted-average cost; historical order-item cost snapshotted at deduction.
- **Automatic consumption (§16.3):** configurable deduction point (ACCEPTANCE / PREPARING
  default / COMPLETION) hooked into order create/transition and kitchen PREPARING sync.
  Idempotent per order item + ingredient. Cancellation returns ingredients **only** when
  cancelled before preparation started; prepared food is never auto-returned (record wastage).
  Stock-managed dishes (§8.4) are blocked at checkout when recipe stock is insufficient.
- **Purchasing (§17):** suppliers CRUD (contact/tax/terms/supplied items), purchase orders with
  approval workflow (DRAFT→PENDING_APPROVAL→APPROVED→SENT→PARTIALLY_RECEIVED/RECEIVED/CANCELLED),
  print/CSV-export page, goods receiving full/partial with accepted/damaged/short, batch/expiry,
  actual unit cost — movements only for accepted quantities. Supplier invoices (linked PO/receipt,
  tax, due date), payments, credit notes, supplier returns with optional credit; outstanding
  balances enforced. Accounting: purchases capitalise into inventory, COGS on consumption —
  invoices are payables, not also expenses (Phase 9 P&L must not double-count).
- **RBAC:** new `inventory.manage`, `recipes.view/manage`, `suppliers.view/manage` (existing
  `inventory.view/adjust`, `purchases.view/manage`); server-checked + Zod + audit-logged.
  Manager + inventory-manager get full access; chef recipes view; accountant purchases view.

## Data
Migration `20261217181435_phase7_inventory_recipes_purchasing`: 15 tables (`suppliers`,
`inventory_items`, `stock_batches`, `stock_movements`, `recipes`, `recipe_lines`,
`stock_counts`, `stock_count_lines`, `wastage_records`, `purchase_orders`,
`purchase_order_lines`, `goods_receipts`, `goods_receipt_lines`, `supplier_invoices`,
`supplier_payments`, `supplier_credit_notes` — 16 with credit notes), 7 enums;
`service_settings` inventory fields; `order_items.cost_snapshot`.
Seed (`prisma/seed-phase7.ts`, idempotent): demo supplier, 8 items with opening stock/batches,
marinade sub-recipe + recipes for first 3 dishes, demo PO `PO-DEMO-001` (SENT), demo invoice.

## Run
`npm install` → `cp .env.example .env.local` → `npm run db:migrate` → `npm run db:seed` →
`npm run dev` → login → Inventory / Recipes / Counts & Wastage / Purchases. No new env vars.

## Tests
Typecheck ✅ · Lint ✅ 0 errors (1 pre-existing warning) · **62/62 tests** (13 files; new:
conversion/costing/alerts/invoice/deduction unit + movement-derived stock/FEFO, consumption
idempotency + cost snapshot + cancel-return, partial receiving + PO status + invoice
outstanding, count variance + wastage threshold integration) · Build ✅ (33 routes incl.
`/admin/inventory`, `/recipes`, `/counts`, `/admin/purchases`, PO print) · Live: unauth 307,
auth 200 with seeded data on all four screens + PO print.
Note: the VM restarted mid-phase and its ephemeral PostgreSQL was lost; DB was rebuilt from
migrations + seed and the full suite re-verified green.

## Known limits
Transfer movements reserved for multi-branch (single location per spec). Wastage image is a
path field (upload endpoint exists from Phase 2). Binary images still cannot snapshot-push via
the GitHub connector; local commit holds them.

## Next
Phase 8 employees & HR.
