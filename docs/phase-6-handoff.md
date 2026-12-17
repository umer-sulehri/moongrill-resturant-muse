# Phase 6 — Kitchen Display System (project.md §14)

Branch `dev/phase-2-website-cms` (not merged to main).

## Implemented
- **Stations (§14.2):** `kitchen_stations` CRUD at `/admin/kitchen/stations` (name, colour, order, active; delete blocked when tickets exist — deactivate instead). Seed: Grill, Main Kitchen, Drinks, Dessert, Bakery. Menu dishes map via Menu → dish → Kitchen station select (`menu_items.kitchen_station_id` relation; legacy label kept in sync). Seed maps existing dishes by label/category.
- **Tickets (§14.1):** one `kitchen_tickets` row per order per station (unassigned items grouped separately), created idempotently for ACCEPTED/PREPARING/READY orders (board load backfills). Board `/admin/kitchen` grouped by station with station filter, order number/channel/service/table, elapsed vs expected prep, notes, item quantity/customisations/item notes.
- **Priority/delay:** expected prep = slowest dish prep snapshot (or configured default); warning ≥75% (configurable), delayed >100%, critical >150%, colour-coded; rush flag sorts first, then most overdue, then oldest.
- **Statuses (§14.3):** item-level `order_items.kitchen_status` + ticket-level derived status; enforced transitions NEW→ACCEPTED→PREPARING→READY→SERVED, cancel from open states. Ready/served timestamps recorded on items and tickets.
- **Order sync:** any item preparing flips order ACCEPTED→PREPARING; all non-cancelled items ready flips order→READY and logs a waiter/customer notification (`notification_logs`, console channel — local log only, honestly not sent) when enabled in settings.
- **Live updates:** 10s polling refresh, new-ticket flash + optional beep (settings toggle; browser may require a prior tap for audio).
- **Settings:** default prep minutes, warning %, sound, notify-on-ready (in `service_settings`).
- **RBAC/audit:** `kitchen.view` board, `kitchen.manage` all mutations, server-checked; audit-logged. Chef role already carries both; waiter is view-only.
- Responsive board (1→4 columns), empty/error states, no dead buttons.

## Data
Migration `20261217180914_phase6_kitchen_display`: `kitchen_stations`, `kitchen_tickets`, `KitchenStatus` enum; `menu_items.kitchen_station_id`; `order_items.kitchen_station_id/kitchen_ticket_id/kitchen_status/prep_time_snapshot/kitchen_ready_at/kitchen_served_at`; `service_settings` kitchen fields; `notification_logs.order_id`.
Seed (`prisma/seed-phase6.ts`, idempotent): 5 stations, dish mapping, demo order `MG-DEMO-KDS-001` (ACCEPTED, tickets on Grill + Main Kitchen).

## Run
`npm install` → `cp .env.example .env.local` → `npm run db:migrate` → `npm run db:seed` → `npm run dev` → login → Kitchen. No new env vars.

## Tests
Typecheck ✅ · Lint ✅ 0 errors (1 pre-existing warning) · **51/51 tests** (new: kitchen transitions/derivation/delay/grouping unit + ticket creation, board grouping, PREPARING/READY sync, ready timestamp, notification log, cancelled exclusion, permission enforcement, station CRUD integration) · Build ✅ (`/admin/kitchen`, `/admin/kitchen/stations`) · Live: unauth 307, auth board 200 with demo tickets grouped, stations 200.

## Known limits
Polling (10s), not websockets. Notification is a local log until email/WhatsApp providers are wired (Phase 10/12). Binary images still cannot snapshot-push via the GitHub connector; local commit holds them.

## Next
Phase 7 inventory & purchasing.
