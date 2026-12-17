# Phase 9 — Finance & Reports (project.md §18, §23)

Branch `dev/phase-2-website-cms`, not merged to main.

## Features
- **Expenses (§18.2):** configurable categories (Rent, Utilities, Salaries, Purchases/Consumables,
  Maintenance, Marketing, Delivery, Internet/Telephone, Other seeded), expense CRUD with
  draft/posted/voided states, tax-included amount, account, supplier link, attachment metadata
  (name/URL). Posted expenses are immutable: voiding posts a REVERSAL ledger entry; only drafts delete.
- **Accounts & ledger (§18.3/§18.5):** cash/bank/other accounts with opening balances; signed
  transaction ledger (income, expense, transfer in/out, deposit, withdrawal, reversal, adjustment);
  transfers net zero; corrections only by reversal with reason; notes + attachment metadata.
- **Linked entries:** order payments/refunds, supplier payments and paid payroll lines auto-post
  idempotent ledger entries (hooks in orders/inventory/hr services) with order/payment/invoice/
  payroll references; "Sync ledger" backfills history idempotently.
- **Income views (§18.1):** sales by service/channel/payment method, discounts, tax, service
  charges, delivery fees, refunds, other income — on /admin/finance and in reports.
- **Reports (§18.4 + §23, 33 reports):** sales summary, by day/week/month, service, channel,
  category, item, best/low sellers, discounts/coupons, refunds/cancellations, payment methods,
  register closing, expenses by category, P&L, income vs expenses, cash flow, receivables,
  supplier payables, payroll expense, tax summary, food cost/margin, ingredient consumption,
  inventory valuation, stock movements, wastage, expiry, purchase history, attendance, payroll,
  reservations/no-show, table utilization, delivery performance, repeat customers.
  Date-range + service/channel filters, pagination, CSV export, per-report calculation definition.
- **Accounting method:** revenue = subtotal − discounts + service + delivery (tax excluded);
  COGS from order cost snapshots (never purchases); net = gross + other income − opex − paid
  payroll. Cash received, receivables and inventory purchases are memo lines (§18.4).
- **Dashboard charts (§23):** real DB daily revenue bars (7/14/30/90d), service breakdown,
  range + generated-at freshness, empty state.
- **Reconciliation:** account balances vs net cash/bank payments and register closings/variances.
- RBAC `finance.view/manage` + `reports.view` server-enforced (Accountant full, Owner/Super Admin
  all), Zod validation, audit log, decimal money.

## Data
Migration `20261217183942_phase9_finance_reports`: `expense_categories`, `finance_accounts`,
`expenses`, `finance_transactions` + 3 enums. Seed: 9 categories, 3 demo accounts, 3 demo
expenses, demo other income. No new env vars.
Run: `npm install` → `cp .env.example .env.local` → `npm run db:migrate` → `npm run db:seed` → `npm run dev`.

## Tests
Typecheck, lint (0 errors), full suite, build and live checks — see commit report.
New: P&L math/reversal/CSV/buckets unit; expense→ledger→void-reversal, transfer, permission,
report aggregation/P&L reconciliation, idempotent sync integration.

## Known limits
Attachments are metadata (name/URL), not uploads. Branch filter arrives with multi-branch work
(single restaurant/branch currently). Binary images still cannot snapshot-push via the GitHub
connector (UTF-8 only) — local commits hold them.
