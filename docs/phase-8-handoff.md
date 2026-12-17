# Phase 8 — Employees & HR (project.md §19)

Branch `dev/phase-2-website-cms`. Not merged to main.

## Implemented
- **Employees** `/admin/employees`: profiles (code, name, contact, restricted address/emergency contact, department, designation, joining date, status, weekly offs, salary structure basic/allowances/overtime rate, linked user account, documents metadata), search/filter/pagination, departments CRUD (delete-with-employees deactivates). Restricted personal/payroll fields redacted unless `employees.manage`/`payroll.view`.
- **Attendance & shifts** `/admin/employees/attendance`: check-in/out, manual entry (reason required), shift CRUD + assignment, late/early/half-day/absent/weekly-off/holiday status, break deduction, worked/overtime minutes, correction requests with approval (recalculates), date-range report with per-employee summary.
- **Leave** `/admin/employees/leave`: leave types (paid/unpaid, days/year), requests (overlap + working-day validation excluding weekly offs/holidays), approval deducts balance + marks attendance ON_LEAVE, insufficient-balance rejection, cancel restores balance/attendance, balances table, holidays CRUD, history.
- **Payroll** `/admin/employees/payroll`: period generation from salary structure + attendance overtime + unpaid-leave/absent deduction (daily basic rate) + unrecovered advances; draft bonus/deduction adjustment; approval locks editing; per-line payment record (method/reference) completes run; **paid payroll immutable** (regeneration/adjustment/re-payment rejected); printable salary slip `/admin/employees/slip?line=…`; salary advances.
- **RBAC:** new `attendance.view/manage`, `leave.view/manage`, `payroll.view/manage`; HR Manager full HR, Restaurant Manager view-only attendance/leave, Accountant payroll view. Server-checked, Zod, audit-logged, decimal money.

## Data
Migration `20261217183415_phase8_employees_hr`: 13 tables (departments, employees, shifts, shift_assignments, attendance, attendance_corrections, leave_types, leave_balances, leave_requests, holidays, salary_advances, payroll_runs, payroll_lines), 7 enums. Seed: 7 departments, 2 shifts, 3 leave types, 4 demo employees with balances/attendance, 1 demo leave request, demo holiday. No new env vars.

## Commands
`npm install` → `cp .env.example .env.local` → `npm run db:migrate` → `npm run db:seed` → `npm run dev`

## Tests
Typecheck ✅ · Lint ✅ 0 errors (1 pre-existing warning) · **71/71 tests** (15 files; new HR unit: shift/overnight, late/early/overtime/half-day, leave days/balance, payroll net, immutability guard; integration: redaction, manual-reason, shift attendance calc, leave balance/attendance/over-balance, payroll generate/adjust/approve/pay/immutability/advance recovery) · Build ✅ · Live: HR pages 307 unauthenticated, 200 after admin login with seeded data.

## Known limits
Documents are metadata (name|URL), not file uploads; salary slip uses browser print; payroll period must be generated once (no silent regeneration — by design); binary images still cannot snapshot-push via GitHub connector.

Next: Phase 9 finance & reports.
