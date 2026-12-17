# Phase 11 — Mobile App (Expo) Handoff

Branch `dev/phase-2-website-cms`, not merged to main.

## Built
- `mobile/` Expo SDK 58 + React Native + TypeScript app (dark/gold, official
  logo/icon/splash, `EXPO_PUBLIC_API_URL`, Expo SecureStore tokens).
- Customer: branch selection (remembered), branch menu search/categories,
  product customization (variants, required/optional add-on groups, qty,
  instructions), cart, checkout delivery/pickup/dine-in with server quote,
  COD/cash/bank/QR + receipt image upload (pending verification), order
  tracking, reservations with availability check, account register/login,
  history, loyalty points display.
- Staff (role/permission-gated tabs): orders board + status transitions,
  kitchen tickets + transitions, tables, reservations + transitions,
  own attendance check-in/out, POS-lite order creation.
- Backend: Bearer token auth for staff + customers (login returns token;
  cookies unchanged for web), new `/api/v1/mobile/*` endpoints with
  server RBAC + branch scope, `docs/api.md` + `docs/openapi.yaml`.

## Verification
- Root typecheck clean; lint 0 errors (1 pre-existing warning).
- Tests 112/112 (22 files), incl. 4 new mobile API contract tests
  (branches, branch menu without cost data, staff 401/Bearer, customer history).
- Production build passes. Mobile `tsc --noEmit` clean.
- `expo config` valid (SDK 58); `expo export --platform android` produced a
  1.6 MB Hermes bundle + assets.
- Live: `/api/v1/mobile/branches` 200, `/menu` 200, staff orders 401 unauthenticated.

## Limits
- No store submission / EAS build; run via Expo Go or a dev build
  (see `mobile/README.md`). Push notifications not wired (provider +
  device registration required). Favourites toggle API exists; favourites
  UI list is minimal (history shows orders/reservations/loyalty).
- Binary logo/icon in local commit only (connector snapshot is UTF-8 only).
