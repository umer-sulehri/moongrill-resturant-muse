# Moon Grill API (v1) — web + mobile contracts

Base: `EXPO_PUBLIC_API_URL` (mobile) / same origin (web). Auth: httpOnly cookie
(web) or `Authorization: Bearer <token>` (mobile, token returned by login and
stored in Expo SecureStore). Staff permissions and branch scope are enforced
server-side on every staff endpoint.

## Public / customer
- `GET /api/v1/mobile/branches` — branches, status, hours, zones, payment config
- `GET /api/v1/mobile/menu?branchId&q&category&available=1` — branch menu (no cost data)
- `GET /api/v1/mobile/menu?slug&branchId` — dish detail with variants/add-ons
- `POST /api/v1/orders/quote` — server-calculated totals (never trust client totals)
- `POST /api/v1/orders` — place order (idempotencyKey supported)
- `GET /api/v1/orders/{number}?phone=` — tracking
- `POST /api/v1/orders/receipt` — multipart receipt upload → verification token
- `GET /api/v1/reservations/availability?startsAt&guests`, `POST /api/v1/reservations`
- `POST /api/v1/account/register|login` → `{customer, token}`; `GET /api/v1/account/me`
- `GET /api/v1/mobile/account/history` — orders, reservations, favourite ids
- `GET|POST /api/v1/account/favourites`, addresses/profile/reorder/loyalty endpoints

## Staff (Bearer, permission + branch scoped)
- `POST /api/v1/auth/login` → `{ok, token}`; `GET /api/v1/auth/me`
- `GET|PATCH|POST /api/v1/mobile/staff/orders` — board, status transition, POS-lite create
- `GET|PATCH /api/v1/mobile/staff/kitchen` — KDS tickets + transition
- `GET /api/v1/mobile/staff/tables`
- `GET|PATCH /api/v1/mobile/staff/reservations`
- `GET|POST /api/v1/mobile/staff/attendance` — own check-in/out

Errors: `{ "error": "message" }` with 400/401/403/404/429 as appropriate.
Machine-readable summary: `docs/openapi.yaml`.
