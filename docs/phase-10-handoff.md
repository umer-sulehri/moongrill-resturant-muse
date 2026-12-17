# Phase 10 — Customer Management & Loyalty (project.md §6.5, §20, §22, §25)

Branch `dev/phase-2-website-cms`, not merged to main.

## Features
- **Customer accounts (§6.5):** register/login/logout (own `customer_sessions` table +
  `mg_customer` cookie, bcrypt passwords, hashed tokens, login throttle), password reset
  via local console-provider token (60 min, single-use, sessions revoked; token returned
  in the API response only outside production so the local flow can complete — no real
  email is sent), profile/contact, saved addresses (default handling), order history,
  reservation history (linked by account, email or phone), reorder (available items to
  cart, unavailable reported), favourite dishes (menu cards + dish page + account),
  notification preferences, marketing opt-in, privacy controls (JSON data export,
  account deletion = anonymise + revoke). Registering claims an existing guest profile
  with the same email/phone so history is kept. Signed-in checkout prefills contact +
  saved address and can redeem loyalty points; guest checkout still works when enabled.
- **Admin customer profiles (§20.1):** `/admin/customers` list (search/status/branch
  filters) and detail (orders, reservations, addresses, favourites, preferences,
  feedback, loyalty, status edit). Branch-scoped staff only see customers with activity
  at, or preference for, their branches. Restricted staff notes need the dedicated
  `customers.notes` permission and are never shown to customers/public pages.
- **Loyalty (§20.2):** ledger-first (`loyalty_entries`, cached balances on `customers`).
  Earn on order completion (per-amount rule × tier multiplier, idempotent per order),
  redeem at checkout (minimum, balance and max-%-of-order caps enforced server-side,
  points trimmed to cap), expiry via chronological FIFO lots (manual run in
  `/admin/loyalty`; safe to schedule), membership tiers (Bronze/Silver/Gold/Platinum
  seeded, editable), audited manual adjustments (`loyalty.manage` + reason), coupon
  integration (convert points → personal single-use coupon; personal coupons are
  account-bound), cancel reverses earn/redeem. Settings in `/admin/loyalty`.
- **Feedback (§20.3):** rating + text, optional order link (verified by account or
  order number + phone, one review per order), moderation queue
  (`/admin/feedback`), publish only when approved **and** customer consented, public
  projection is first-name only (no phone/email/address), admin responses shown
  publicly, published reviews + average on the homepage.
- **Promotions (§22):** percentage / fixed / coupon code / BOGO (buy X get Y, cheapest
  units discounted, complete groups only), category- and item-scoped, minimum order,
  maximum discount, total usage + per-customer limits (tracked in `promotion_usages`,
  freed on cancellation), start/end dates, weekday + time windows (overnight supported),
  service and branch restrictions, automatic (no-code) item/category/BOGO offers,
  homepage promotional banners, featured items (existing Menu flag), newsletter
  subscribers + campaigns. All eligibility/discounts calculated server-side in the
  order quote; browser totals never trusted. Admin CRUD in `/admin/promotions`
  (used promotions deactivate instead of deleting, preserving history).
- **Notifications (§25):** templates + enable/disable per event/channel
  (`/admin/notifications`, 24 events × console/email/WhatsApp/push/in-app), delivery log
  with status/attempts/errors, bounded retries with exponential backoff (max 5),
  idempotency keys per event+channel (retried events never duplicate), customer channel
  preferences honoured. Wired events: order created/accepted/ready/out-for-delivery/
  completed/cancelled, staff new order, reservation created/confirmed/cancelled (+ other
  transitions), customer welcome/password reset, loyalty earned/expired, feedback
  published, newsletter campaigns. **Local provider is console**: messages are logged
  (server log + `notification_logs`, status LOGGED) — no email/WhatsApp/push is really
  sent until a provider is configured; UI states this honestly.
- **RBAC:** new permissions `customers.notes`, `loyalty.view/manage`,
  `feedback.view/moderate`, `promotions.view/manage`, `notifications.view/manage`
  (server-enforced in services and actions; role defaults updated). Zod validation,
  audit log entries, Decimal money, transactions for order+redeem/usage, adjustments,
  conversions and account deletion.

## Data
Migration `20261218001000_phase10_customers_loyalty`: new tables `customer_addresses`,
`customer_sessions`, `password_reset_tokens`, `customer_favourites`, `customer_notes`,
`loyalty_settings`, `loyalty_entries`, `feedback`, `promotion_usages`,
`notification_templates`, `newsletter_campaigns`; extended `customers` (password,
status, preferences, notification prefs, marketing opt-in, loyalty balances, preferred
branch; unique email), `promotions` (BOGO fields, category/branch/customer scope,
weekdays/time, banner fields), `orders` (loyalty redeemed/discount/earned),
`reservations` (customer + branch link), `notification_logs` (template/customer/branch,
attempts, retry, idempotency key). Enums `CustomerStatus`, `LoyaltyEntryType`,
`FeedbackStatus`, `DiscountType += BOGO`.
Note: the local DB schema already matched all prior migrations but they were not
recorded in `_prisma_migrations`; they were baselined with `migrate resolve --applied`
(verified empty diff first), then the Phase 10 migration was generated/applied.
Seed (`prisma/seed-phase10.ts`, idempotent): loyalty settings + tiers, all notification
templates (console on, other channels off), demo customer
`demo@moongrill.local` / `DemoCustomer123!` with address/favourite/250 welcome points,
demo promotions (`BOGO-DEMO`, `CAT15`, `HAPPYHOUR`, automatic banner offer), one
published + one pending feedback, newsletter subscriber, promotion-usage backfill.
No new env vars.

Run: `npm install` → `cp .env.example .env.local` → `set -a; . ./.env.local; set +a;
npm run db:migrate` → `npm run db:seed` → `npm run dev`.

## Tests
- Typecheck clean; lint 0 errors (1 pre-existing warning in `eslint.config.mjs`).
- Full suite **108/108** (21 files). New: `tests/unit/phase10.test.ts` (13 — loyalty
  earn/tiers/redeem caps/FIFO expiry, promotion scope/BOGO/limits/weekday-time,
  notification rendering/retry, feedback moderation/privacy) and
  `tests/integration/phase10.test.ts` (8 — auth register/login/reset, profile/addresses/
  favourites/restricted-notes RBAC, loyalty adjust-audit/redeem/earn-idempotent/
  cancel-reversal, expiry once-only, BOGO + usage/per-customer limits, feedback
  moderation/consent/privacy, notification idempotency/disabled/retry, reorder/export).
- Build passes. Live checks on port 3210 (own server, stopped afterwards; other
  agents' servers untouched): homepage banner + published feedback, `/account` flows,
  demo customer login + `/api/v1/account/me`, admin customers/loyalty/feedback/
  promotions/notifications all 200, guest feedback submit → PENDING, quote with
  `BOGO-DEMO` + 100 loyalty points on 3× burger: subtotal 2250, BOGO −750, loyalty
  −100, total 1470 (PKR).

## Known limits
- Notifications/newsletter/password-reset use the **console provider only** — nothing is
  really emailed/messaged until email/WhatsApp/push providers are configured; enabling
  those channels today still logs via console (status LOGGED, never faked as SENT).
- Points expiry and notification retries run from admin buttons / service calls; no
  scheduler is wired yet (Phase 12 can cron `expirePoints` + `retryDueNotifications`).
- Customer-segment promotion restrictions remain future work per §22 (personal coupons
  cover the account-bound case). Reorder restores items/quantities, not variants/add-ons.
- Binary images still cannot snapshot-push via the GitHub connector (UTF-8 only) —
  local commits hold them.

## Next phase
Phase 11 — Mobile app (React Native + Expo) on `/api/v1` (customer account, menu,
ordering, reservations, loyalty endpoints already exist), then Phase 12 QA/production
(real providers, scheduler, backups, deployment).
