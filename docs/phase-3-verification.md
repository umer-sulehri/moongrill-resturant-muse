# Phase 3 Verification — Menu Management (project.md §6.3, §8)

Audited against commit `0b44207` (Phase 2) before completion work. Status key:
**Full** = implemented end-to-end · **Partial** = schema or UI only / incomplete ·
**Missing** = absent. Final column records state after Phase 3 completion work.

| # | Requirement (project.md) | Pre-audit | Evidence (pre-audit) | After completion |
|---|---|---|---|---|
| 8.1 | Category create/edit | Full | `src/app/admin/menu/page.tsx`, `saveEntity` in `src/app/admin/actions.ts` | Full |
| 8.1 | Category delete **or archive** | Partial | Hard delete only; fails when dishes exist | Archive + restore + delete |
| 8.1 | Name, description, image, slug | Full | `MenuCategory` schema; slug auto-generated | Full (slug shown in admin) |
| 8.1 | Parent category / subcategory | Partial | `parentId` in schema, no admin UI, no public browsing | Full: parent selector, cycle guard, public subcategory chips, parent filter includes children |
| 8.1 | Display order | Full | `sortOrder` field + ordering queries | Full |
| 8.1 | Active/inactive | Full | `isActive` | Full |
| 8.1 | Website visibility | Full | `showOnWebsite`; enforced in `getMenu` categories but **not** on items of hidden categories | Full: item query excludes hidden/inactive/archived categories |
| 8.1 | Service availability rules (category) | Partial | Flags stored, not enforced publicly | Full: enforced in availability engine |
| 8.2 | Dish create/edit | Full | `ItemForm`, `saveMenuItem`, Zod `menuItemSchema` | Full |
| 8.2 | Dish archive | Missing | Delete only | Archive + restore + delete |
| 8.2 | Multiple images | Missing | Single `imagePath` | `MenuItemImage` gallery (ordered, alt text) + primary image |
| 8.2 | Description, category, SKU | Full | Schema + form | Full |
| 8.2 | Base price (decimal) | Full | `Decimal(10,2)` | Full |
| 8.2 | Tax class | Full | Free-text field | Full |
| 8.2 | Preparation time | Full | `prepTimeMinutes`, shown on card | Full |
| 8.2 | Dietary labels, allergens | Full | Arrays, card display | Full + dietary filter |
| 8.2 | Ingredients display | Partial | Stored/admin, not shown publicly | Shown on card + detail page |
| 8.2 | Kitchen station | Full | Stored/admin (KDS is Phase 6) | Full |
| 8.2 | Active/published status | Full | `isActive` | Full (+ archived state) |
| 8.2 | Featured/popular/new flags | Full | Schema + form + badges | Full |
| 6.3 | Cost estimate (admin-only) | Missing | No field | `costPrice`, admin-only, never in public queries/UI |
| 8.3 | Variants (portion/size, price delta) | Full | `MenuVariant`, line-format editor | Full |
| 8.3 | Variant availability + default | Partial | Schema fields, not editable; public hides unavailable | Editable per variant; default honoured in selector |
| 8.3 | Add-on groups/options, price | Full | `AddOnGroup`/`AddOn` | Full |
| 8.3 | Required vs optional groups | Partial | `isRequired` schema, hardcoded false on save | Editable |
| 8.3 | Min/max selections | Partial | Schema, hardcoded `0..count` on save | Editable + validated (min ≤ max, required ⇒ min ≥ 1) |
| 8.3 | Availability per add-on option | Partial | Schema, not editable | Editable; unavailable hidden publicly |
| 8.3 | Selected options + price snapshots on order item | Deferred | Orders are Phase 5; no order model yet | Selector computes exact total; snapshot lands with Phase 5 orders (documented, not faked) |
| 8.4 | Dine-in/pickup/delivery enable (item) | Full | Flags + badges | Full + service filter |
| 8.4 | Service-specific price override | Missing | — | `dineInPrice`/`pickupPrice`/`deliveryPrice`, service-aware public pricing |
| 8.4 | Service-specific availability | Partial | Enable flags only | Flags + category rules + schedule combined in engine |
| 8.4 | Schedule by weekday and time | Missing | — | `availableDays`, `availableFrom`, `availableTo` (overnight supported) |
| 8.4 | Temporary sold-out | Partial | `isAvailable` toggle, no expiry | + `soldOutUntil` auto-expiry |
| 8.4 | Stock-based availability | Missing | Inventory is Phase 7 | `stockManaged` opt-in flag stored; engine honours sold-out state; automatic deduction arrives Phase 7 (documented) |
| 8.4 | Visible-but-unavailable explained | Partial | "Sold out" badge only | Explicit reason text (sold out / schedule / service) on card + detail |
| 6.3 | Browse categories + subcategories | Partial | Flat chips | Parent + subcategory chips |
| 6.3 | Search dishes | Full | `getMenu({search})` name+description | Full (+ ingredients) |
| 6.3 | Filter category | Full | Slug filter | Full (parent includes children) |
| 6.3 | Filter dietary | Missing | — | Dietary filter |
| 6.3 | Filter price | Missing | — | Max-price filter |
| 6.3 | Filter availability | Missing | — | Available-now filter (engine) |
| 6.3 | Dish image/description/price/prep/labels | Full | `MenuItemCard` | Full |
| 6.3 | Ingredients + allergens view | Partial | Allergens only | Both |
| 6.3 | Select portion/size | Partial | Display list only | Interactive selector on detail page |
| 6.3 | Select optional/mandatory add-ons | Partial | Display only | Interactive, min/max/required enforced in UI logic |
| 6.3 | Special instructions | Missing | — | Field in selector (persisted with Phase 5 cart/order) |
| 6.3 | Add to cart | Deferred | Cart/checkout = Phase 5 (§6.4) | Not faked; selector shows exact total, ordering note |
| 6.3 | Item + service-specific availability | Partial | Badges | Engine-driven status + reasons + service filter |
| 6.3 | Applicable discounts | Partial | Compare-at price only; promotions not surfaced per dish | Active promotion shown on card/detail with discounted price |
| 6.3 | Item detail page | Missing | — | `/menu/[slug]` with gallery, selector, related info |
| 3.3 | Server validation, RBAC, audit | Full | Zod, `menu.manage`, audit log | Full (new fields validated) |
| 3.3 | No internal cost exposed | Full | No cost field existed | Cost selected out of public queries |

## Tested successfully (pre-audit)
- Menu search + category filter + variants/add-ons present: `tests/integration/cms.test.ts`.
- CMS settings update reflected publicly; newsletter/contact persistence (same file).
- Permissions resolution: `tests/unit/permissions.test.ts`; CMS validation: `tests/unit/cms-validation.test.ts`.
- Typecheck/lint/build/live page checks from Phase 2 handoff.

## Needed testing (pre-audit) → added in completion work
- Availability engine: schedule windows, overnight, sold-out expiry, category/item service rules.
- Service price override selection; promotion discount calculation.
- Add-on selection validation (min/max/required); variant default.
- Public menu filters (dietary/price/availability/service/subcategory) against DB.
- Archive hides category/item publicly; restore re-shows.
- Cost price absent from public menu payload.
