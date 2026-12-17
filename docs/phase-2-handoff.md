# Moon Grill RMS — Phase 2 Handoff (2026-12-17)

Branch: `dev/phase-2-website-cms` (from `main` @ `cc8ba9a`). Not pushed (GitHub write access
blocked, 403 — parent/Umer handles push). Auth/RBAC from Phase 1 untouched; existing
permissions reused (`website.view` to view CMS, `website.publish` to edit/publish,
`menu.view` / `menu.manage` for menu) — the 32-permission catalogue is unchanged.

## What was built

### Database (migration `20261217173837_phase2_website_cms_menu`)
New tables: `site_settings` (branding, logo/favicon, colors, contact, address, socials, SEO,
OG image, footer/copyright), `opening_hours` (per weekday), `hero_slides`,
`homepage_sections` (ABOUT/FEATURED_DISH/STRENGTHS/RESERVATION_CTA/CUSTOM, order + enabled),
`testimonials`, `gallery_images`, `event_posts`, `newsletter_subscribers`, `contact_messages`,
`menu_categories` (parent/subcategory-ready, service flags), `menu_items` (Decimal price +
compare-at, image, description, ingredients, allergens[], dietary[], prep time, kitchen
station, tax class, featured/popular/new, available/active, dine-in/pickup/delivery flags),
`menu_variants`, `add_on_groups`, `add_ons`, `promotions` (PERCENT/FIXED, code, window).
All tenant-scoped by `restaurantId` with indexes; slugs unique per restaurant.

Seed (`prisma/seed-phase2.ts`, idempotent, clearly-labelled demo): settings with demo
contact/address, Mon–Sun hours (Fri 2 PM open), 3 hero slides, 4 homepage sections,
3 testimonials, 6 gallery images, 2 published events, 5 categories, 12 dishes with PKR prices,
variants + add-ons on biryani/platter, 1 demo promotion (`DEMO10`).

### Public site (Grilli recreation from project.md §2 tokens — no theme assets in repo)
Dark smoky-black + gold, Forum display / DM Sans body via `next/font`, responsive,
reduced-motion respected, visible focus states, `next/image` everywhere, local generated
placeholder images in `public/assets/` (32 JPGs, alt text, no hotlinks).
- Layout: DB-driven topbar (address, today's hours, phone/email), header nav + Find a Table
  CTA + mobile menu, footer (about, contact, hours, quick links, socials, newsletter).
- `/` hero slider (auto-advance + manual, reduced-motion safe), promotion strip, category
  cards → filtered menu, about, featured dish (price from featured menu item), menu preview,
  testimonials, strengths, gallery, events, reservation CTA + working newsletter form (DB).
- `/menu` server-side search (`?q=`) + category filter (`?category=`), item cards with
  variants/add-ons, dietary/allergen/prep/service badges, sold-out state, empty state.
- `/about` (CMS about + real counts + strengths + gallery), `/contact` (details + hours +
  form stored to `contact_messages`, reviewed in admin), `/reservation` (hours + contact +
  honest "online booking in Phase 4" note — no fake booking).
- SEO: metadata/OG from CMS, `sitemap.xml`, `robots.txt` (admin/login/API disallowed).

### Admin CMS (server actions + Zod, audit-logged, success/error/empty states)
- `/admin/website` — branding/contact/social/SEO/colors edit, opening-hours editor,
  contact-message inbox (mark read/delete), newsletter subscribers list.
- `/admin/website/content` — CRUD for hero slides, homepage sections, testimonials,
  gallery, events (create/edit/delete, order, visibility toggles).
- `/admin/menu` — categories CRUD; dishes CRUD (price, compare-at, availability, featured/
  popular/new, service flags, allergens/dietary CSV, variants as `Name | delta` lines,
  add-ons as `Group | Name | price` lines); promotions CRUD.
- Image upload: `POST /api/v1/admin/upload` (auth + `website.publish`/`menu.manage`,
  JPG/PNG/WebP/GIF only, ≤5 MB, UUID filename → `public/uploads/`, gitignored) plus
  image-path field on every image input.
- AdminShell nav: Website CMS / Homepage Content / Menu now live (Soon removed);
  mobile admin nav added. Dashboard shows real menu/subscriber/unread-message counts.

### Code layout
`src/server/cms.ts` (public queries + validated writes), `src/lib/validation/cms.ts` (Zod),
`src/lib/format.ts` (PKR/time/slug), `src/components/site/*`, `src/components/admin/*`
(generic EntityManager + ImageField), `src/app/(site)/*`, `src/app/admin/{website,menu}`,
`src/app/admin/actions.ts`, `src/app/api/v1/{newsletter,contact,admin/upload}`.

## Verification (exact results, 2026-12-17)
- Migration applied to local PostgreSQL `moongrill_rms`; seed run twice — counts stable
  (settings 1, hours 7, hero 3, sections 4, testimonials 3, gallery 6, events 2,
  categories 5, items 12, variants 4, add-on groups 1, add-ons 3, promotions 1).
- `npm run typecheck` ✅ · `npm run lint` ✅ (0 errors; 1 pre-existing warning in
  `eslint.config.mjs`) · `npm test` ✅ 13/13 (4 Phase 1 RBAC + 6 validation/format unit +
  3 DB integration: CMS settings update reflected in public query, newsletter/contact
  persistence, menu search/category/variants) · `npm run build` ✅ (19 routes).
- Live server (`next start`, port 3100) curl checks: `/`, `/menu`, `/menu?category=bbq-grill`,
  `/menu?q=biryani`, `/about`, `/contact`, `/reservation`, `/sitemap.xml`, `/robots.txt`
  all 200 with expected content; `/admin/dashboard` unauthenticated → 307 to `/login`;
  login with seed admin ✅; `/admin/dashboard`, `/admin/website`, `/admin/website/content`,
  `/admin/menu` all 200; newsletter POST ok / invalid email 400; contact POST ok;
  upload unauthenticated 401, authenticated ok (file created, then cleaned up),
  bad file type 400. Test rows/files removed after verification.

## Environment notes / known issues
- `.env.local` from Phase 1 reused (never committed). Prisma CLI does not read `.env.local`:
  prefix DB commands with `set -a; . ./.env.local; set +a;`.
- `prisma generate` engine-checksum download from binaries.prisma.sh reset repeatedly through
  the proxy (curl worked, Node fetch did not). Workaround used:
  `PRISMA_QUERY_ENGINE_LIBRARY=$PWD/node_modules/@prisma/engines/libquery_engine-debian-openssl-3.0.x.so.node npx prisma generate`
  (checksum verified identical). May not be needed on Umer's machine.
- Demo content + placeholder images must be replaced with real Moon Grill details/photos
  via the CMS before launch. Demo phone/address are labelled "(demo)".
- Not in Phase 2 (by design): cart/checkout/ordering (Phase 5), table booking (Phase 4),
  draft/preview publishing workflow, per-item promotion linking in UI (model supports it),
  subcategory UI (model supports parent categories), email sending for newsletter/contact
  (stored in DB only), image resizing/CDN (local uploads only).
- Restaurant Manager role has `website.view` + `menu.manage` but not `website.publish`,
  so it can edit the menu but only view website settings — grant `website.publish` if desired.
