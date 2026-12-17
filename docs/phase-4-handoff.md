# Phase 4 Handoff — Tables & Reservations (project.md §10–§11)

Branch: `dev/phase-2-website-cms` (not merged to main).

## Implemented
- Floors, sections, tables (number/capacity/shape/position/size/rotation/status/description/waiter/active).
- Visual floor plan: drag-and-drop placement (persisted), zoom, section filter, status legend,
  overlap warning, responsive scroll view. Table states: available, reserved, seated, waiting order,
  ordering, serving, bill requested, payment pending, cleaning, unavailable.
- Table operations: seat walk-in (session), assign waiter, merge/split, request bill, close session
  → cleaning → available, occupancy start/end via sessions.
- Reservation settings: advance window, min notice, duration, buffer, slot interval, max guests,
  max bookings/slot, table selection on/off, deposit flag/amount, cancellation cutoff, no-show
  policy, auto/admin confirmation, email required.
- Server availability engine: capacity, duration + buffer conflicts, opening hours, table
  closures/unavailable, merged tables, occupied sessions for near-term slots, slot booking cap.
- Double-booking prevention: serializable transaction + PostgreSQL advisory lock + conflict
  re-check inside the transaction (integration-tested).
- Customer journey on `/reservation`: date/time/guests → availability → optional table choice →
  details/preferences/requests → confirmation with reference; cancel by reference + phone
  (cutoff enforced). API: `GET /api/v1/reservations/availability`, `POST /api/v1/reservations`,
  `POST /api/v1/reservations/cancel`.
- Admin calendar: daily/weekly/monthly views, search (name/phone/reference), status filter,
  manual/phone/walk-in bookings, confirm/reject/arrive/seat/complete/cancel/no-show with enforced
  transitions, assign/change table with conflict check, status history.
- Notifications: console/log provider — `notification_logs` rows, clearly "logged, not sent" locally.
- Seed: 1 floor, 2 sections, 8 demo tables, settings, 1 demo reservation (idempotent).

## Data
Migration `20261217175855_phase4_tables_reservations`: floors, dining_sections, dining_tables,
table_sessions, reservation_settings, reservations, reservation_history, notification_logs
(+ TableShape/TableStatus/ReservationStatus/ReservationSource enums).

## Known limitations (honest)
- Deposit is a setting only; payment collection arrives with Phase 5 payments.
- Waitlist not implemented (not in §11 core journey; notification event noted for later).
- Transfer order/table session and split-bill need orders (Phase 5).
- Email/WhatsApp sending not wired; local log provider only, per spec for development.
- Binary images (incl. official logo) cannot snapshot-push via the GitHub connector (UTF-8 only);
  they are committed locally and sync via a normal git push/pull.
