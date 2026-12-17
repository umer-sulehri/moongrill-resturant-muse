# Phase 12 Handoff — QA & Production Readiness

Branch `dev/phase-2-website-cms`, not merged to main, nothing deployed.

## Done
- Traceability checklist: `docs/phase-12-qa.md` (spec §2–§38 honest status;
  knowledge base §24 missing, notifications console-only, MFA/push pending).
- E2E critical journey test (branch delivery + bank receipt verify → kitchen
  → dispatch → complete → loyalty once, spoofed receipt rejected) +
  security unit tests. Suite: **116/116 tests, 24 files**.
- Security fixes: CSP/security headers/HSTS, magic-byte upload sniffing,
  public-endpoint rate limits, fail-fast prod env validation, API
  correlation IDs, error/404 pages, `/api/health`.
- Performance: AVIF/WebP, compression, asset caching, 3 indexes added
  (migration `20261218010000_phase12_indexes`).
- DB: clean migrate+seed from empty DB verified (98 tables); backup/restore
  scripts verified end-to-end.
- Production config: standalone output, `Dockerfile`,
  `docker-compose.prod.yml`, `.dockerignore`, `mobile/eas.json`.
- Docs: architecture, ERD (97 models), admin guide, deployment (VPS/Vercel),
  go-live checklist.
- Verification: typecheck clean, lint 0 errors (1 pre-existing warning),
  production build pass, standalone server live (health ok, home/menu 200,
  admin 307, newsletter 429 after limit, headers present), mobile
  typecheck + Android export pass.

## Go-live blockers (need Umer)
Real branch/menu/price/photo/bank/QR data replacing DEMO seed; domain +
hosting; production secrets + admin password change; backup schedule;
optional email/WhatsApp/payment providers; Expo/store accounts for mobile.
See `docs/go-live-checklist.md`.

## Commands
Local: `npm install && cp .env.example .env.local && npm run db:migrate &&
npm run db:seed && npm run dev`. Prod: see `docs/deployment.md`.
