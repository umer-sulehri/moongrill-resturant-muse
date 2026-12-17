# Restaurant Management System (RMS)

## Master Project Specification --- `project.md`

**Document type:** Product Requirements Document (PRD) + Functional
Specification + Technical Blueprint\
**Project status:** Testing / local development phase\
**Primary application:** Restaurant website + administration dashboard\
**Mobile application:** Customer and staff experiences\
**Database:** PostgreSQL\
**Primary web framework:** Next.js (App Router) + TypeScript\
**Mobile framework:** React Native + Expo (shared backend/API)\
**Design reference:** Grilli --- Amazing & Delicious Food theme\
**Initial deployment target:** Local development on the developer's
computer

------------------------------------------------------------------------

# 1. Project Vision

Build a complete, integrated Restaurant Management System (RMS) that
operates the restaurant's public website, online ordering, table
reservations, physical point of sale (POS), kitchen workflow, inventory,
purchasing, employees, payroll, finance, customer relationships, and
reporting.

This is not only a restaurant landing page. It is a connected business
platform with three primary interfaces:

1.  **Customer website:** Public restaurant website, menu browsing,
    online ordering, reservations, customer accounts, and order
    tracking.
2.  **Admin and staff dashboard:** A private web application for owners,
    managers, cashiers, waiters, kitchen staff, inventory staff, HR,
    accountants, and delivery staff.
3.  **Mobile applications:** Customer mobile app and staff mobile app,
    using the same business rules and backend services as the website
    and dashboard.

All interfaces must use one central database and shared business logic.
A change to a menu item, price, availability, promotion, opening hour,
or service setting must be reflected consistently in all applicable
interfaces.

## 1.1 Product goals

-   Give the restaurant owner full control over website content and
    restaurant operations without needing a developer for routine
    changes.
-   Provide a premium, responsive customer website based on the supplied
    Grilli theme.
-   Support dine-in, pickup/takeaway, and delivery.
-   Manage table layouts, table availability, reservations, walk-ins,
    and waitlists.
-   Support both online orders and orders created by staff through the
    physical POS.
-   Connect recipes to inventory so ingredient consumption can be
    calculated from confirmed sales.
-   Track purchases, suppliers, expenses, payments, payroll, and
    profitability.
-   Provide live operational visibility through dashboards and
    notifications.
-   Build a reliable local testing environment with seeded sample data
    and documented setup instructions.
-   Keep the architecture ready for future production deployment and
    additional branches, while initially operating one restaurant
    location.

## 1.2 Initial scope decisions

The following decisions are the current project baseline:

  -----------------------------------------------------------------------
  Area                                Decision
  ----------------------------------- -----------------------------------
  Restaurant locations                One location initially; design
                                      database for future branches

  Customer website                    Yes

  Admin dashboard                     Yes, full admin control

  Staff dashboard                     Yes, role-based access

  Customer mobile app                 Planned

  Staff mobile app                    Planned

  Ordering                            Website + physical POS

  Services                            Dine-in + pickup + delivery

  Payments                            Cash + online payment integration

  Reservations                        Online customer booking + manual
                                      admin booking

  Database                            PostgreSQL

  Development                         Must run locally

  Public website theme                Supplied Grilli theme

  Admin visual design                 Separate modern operational
                                      dashboard
  -----------------------------------------------------------------------

Payment gateways must be configurable. During local testing, provide a
safe test/manual payment mode; do not require live payment credentials
to run the application.

------------------------------------------------------------------------

# 2. Design System and Theme Requirements

## 2.1 Design reference

Use the supplied **Grilli --- Amazing & Delicious Food** HTML theme and
its accompanying style guide as the visual reference for the public
customer website.

The theme contains these visual and content patterns:

-   Top information bar with location, opening hours, phone, and email.
-   Header with logo, navigation, and booking call-to-action.
-   Hero slider with large food/restaurant imagery and prominent
    headings.
-   Food category/service cards.
-   About/story section.
-   Featured or special dish section.
-   Menu listing with food images, descriptions, and prices.
-   Testimonials.
-   Reservation form.
-   Restaurant strengths/features.
-   Events/news section.
-   Footer with contact information, newsletter, and social links.
-   Menu and About pages.

Do not copy dummy content such as London addresses, sample phone
numbers, placeholder email addresses, or sample food descriptions into
the real restaurant configuration. These must be editable and initially
populated with clearly identified demo content.

## 2.2 Theme colors

Use the supplied theme palette as the starting point:

  Token             Reference value            Intended use
  ----------------- -------------------------- ---------------------------------
  Gold Crayola      `hsl(38, 61%, 73%)`        Primary accent, CTA, highlights
  Quick Silver      `hsla(0, 0%, 65%, 1)`      Muted text
  Davys Grey        `hsla(30, 3%, 34%, 1)`     Secondary surfaces/text
  Smoky Black 1     `hsla(40, 12%, 5%, 1)`     Main dark background
  Smoky Black 2     `hsla(30, 8%, 5%, 1)`      Alternate dark background
  Smoky Black 3     `hsla(0, 3%, 7%, 1)`       Deep background
  Eerie Black 1     `hsla(210, 4%, 9%, 1)`     Cards/surfaces
  Eerie Black 2     `hsla(210, 4%, 11%, 1)`    Alternate surfaces
  Eerie Black 3     `hsla(180, 2%, 8%, 1)`     Deep surface
  Eerie Black 4     `hsla(0, 0%, 13%, 1)`      Borders/surfaces
  White             `hsla(0, 0%, 100%, 1)`     Main light text
  White alpha 20%   `hsla(0, 0%, 100%, 0.2)`   Subtle borders
  White alpha 10%   `hsla(0, 0%, 100%, 0.1)`   Subtle overlays

Define CSS variables/tokens rather than repeating raw colors across
components. Admin dashboard may use a more practical neutral interface,
but should retain the restaurant's gold accent and brand identity.

## 2.3 Typography

-   Display / headings: `Forum`, cursive.
-   Body / controls: `DM Sans`, sans-serif.
-   Use the supplied Google Fonts or locally hosted fonts if practical.
-   Keep heading hierarchy consistent and readable.
-   Avoid oversized decorative typography in admin tables and forms.

## 2.4 Theme behavior

-   Preserve the elegant, premium, dark restaurant aesthetic on the
    public website.
-   Use high-quality food photography, generous spacing, subtle borders,
    restrained gold accents, and clear CTAs.
-   Use responsive navigation and mobile-friendly menus.
-   Use accessible contrast and visible focus states.
-   Add tasteful transitions; respect reduced-motion preferences.
-   Do not use the public site's decorative layout for operational admin
    tables, inventory forms, or POS screens.
-   Admin screens should prioritize speed, clarity, readability,
    keyboard usability, and dense operational information.
-   Provide a consistent light/dark admin theme only if implemented as a
    real setting; do not create a nonfunctional toggle.

## 2.5 Asset handling

-   Keep theme images, logos, icons, and fonts in organized local asset
    directories.
-   Use optimized images and Next.js image handling.
-   Provide meaningful alt text.
-   Never depend on hotlinked images for core website content.
-   Admin must be able to upload, replace, reorder, and remove supported
    images.
-   Validate file type and size and store image metadata.
-   Local development must work with local placeholder/demo assets.

------------------------------------------------------------------------

# 3. Application Architecture

## 3.1 Recommended architecture

Use a modular Next.js application for the web experience and shared
backend in the same codebase initially. The mobile app will consume
documented API endpoints from this backend.

**Web application** - Next.js App Router. - TypeScript. - React. -
Tailwind CSS. - shadcn/ui or equivalent accessible primitives for admin
components. - React Hook Form and Zod for form handling and
validation. - Prisma ORM (or a consistently applied PostgreSQL ORM
selected at project initialization). - PostgreSQL.

**Mobile application** - React Native with Expo. - TypeScript. - Shared
API client and validation contracts where practical. - Customer and
staff role-specific navigation. - Push notifications in a later
integration phase.

**Backend** - Next.js Route Handlers for versioned API endpoints. -
Server-side business services separated from UI components. -
Server-side authentication and authorization. - Database transactions
for critical workflows. - Background jobs/queue abstraction for
notifications, scheduled tasks, and report generation when needed. -
OpenAPI documentation for the API used by mobile clients.

Do not place all business logic inside React components or page files.
Keep domain services reusable by website, admin, POS, and mobile
clients.

## 3.2 Suggested repository structure

``` text
restaurant-rms/
├── project.md
├── README.md
├── package.json
├── pnpm-lock.yaml
├── .env.example
├── .gitignore
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── public/
│   ├── assets/
│   │   ├── images/
│   │   ├── icons/
│   │   └── fonts/
│   └── uploads/
├── src/
│   ├── app/
│   │   ├── (public)/
│   │   │   ├── page.tsx
│   │   │   ├── menu/
│   │   │   ├── about/
│   │   │   ├── contact/
│   │   │   ├── reservation/
│   │   │   ├── cart/
│   │   │   ├── checkout/
│   │   │   ├── account/
│   │   │   └── orders/
│   │   ├── (auth)/
│   │   │   ├── login/
│   │   │   ├── register/
│   │   │   └── forgot-password/
│   │   ├── admin/
│   │   │   ├── dashboard/
│   │   │   ├── website/
│   │   │   ├── menu/
│   │   │   ├── orders/
│   │   │   ├── pos/
│   │   │   ├── kitchen/
│   │   │   ├── tables/
│   │   │   ├── reservations/
│   │   │   ├── inventory/
│   │   │   ├── recipes/
│   │   │   ├── purchases/
│   │   │   ├── suppliers/
│   │   │   ├── employees/
│   │   │   ├── attendance/
│   │   │   ├── payroll/
│   │   │   ├── finance/
│   │   │   ├── customers/
│   │   │   ├── delivery/
│   │   │   ├── promotions/
│   │   │   ├── reports/
│   │   │   ├── knowledge-base/
│   │   │   └── settings/
│   │   └── api/
│   │       └── v1/
│   ├── components/
│   │   ├── public/
│   │   ├── admin/
│   │   ├── pos/
│   │   ├── kitchen/
│   │   ├── forms/
│   │   └── shared/
│   ├── features/
│   │   ├── auth/
│   │   ├── website-cms/
│   │   ├── menu/
│   │   ├── orders/
│   │   ├── reservations/
│   │   ├── tables/
│   │   ├── inventory/
│   │   ├── recipes/
│   │   ├── purchasing/
│   │   ├── finance/
│   │   ├── employees/
│   │   └── reporting/
│   ├── lib/
│   │   ├── auth/
│   │   ├── db/
│   │   ├── permissions/
│   │   ├── validation/
│   │   ├── api/
│   │   ├── uploads/
│   │   └── utilities/
│   ├── server/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── policies/
│   │   └── jobs/
│   ├── hooks/
│   ├── types/
│   └── styles/
├── mobile/
│   └── README.md
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
└── docs/
    ├── architecture.md
    ├── database-erd.md
    ├── api.md
    └── local-setup.md
```

This is a target structure, not a requirement to create empty folders.
Create modules as they are implemented.

## 3.3 Core engineering rules

-   Use TypeScript strict mode.
-   Use server components by default; use client components only when
    interactivity requires them.
-   Validate all untrusted input on the server.
-   Never trust client-submitted prices, totals, permissions, stock
    quantities, or reservation availability.
-   Use database transactions for order placement, payment recording,
    stock movements, and reservation allocation.
-   Use decimal/numeric database types for currency.
-   Store timestamps consistently in UTC and render using the configured
    restaurant timezone.
-   Use pagination, filtering, sorting, and search for large lists.
-   Add indexes for common lookups and reporting filters.
-   Keep audit records for sensitive operations.
-   Use soft deletion only where historical/business records must remain
    available; financial records must not be silently deleted.
-   Avoid duplicated business logic between website and admin.
-   Provide loading, empty, success, and error states for every major
    screen.
-   No dead buttons, fake charts, nonfunctional filters, or hardcoded
    dashboard numbers in completed modules.

------------------------------------------------------------------------

# 4. Local Development Requirements

The application must be runnable locally on a developer machine without
production hosting.

## 4.1 Local services

Required: - Node.js LTS compatible with the selected Next.js version. -
Package manager: pnpm (recommended) or npm. - PostgreSQL local server. -
Environment variables from `.env.local`. - Local file storage for
development uploads.

Optional: - Docker Compose for PostgreSQL if the developer wants it.
Docker must not be mandatory. - Mail testing service or local SMTP
catcher. - Local payment simulation. - Realtime service running in
development mode.

## 4.2 Environment variables

Provide `.env.example` with documented placeholders, for example:

``` env
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:3000

DATABASE_URL="postgresql://postgres:password@localhost:5432/restaurant_rms?schema=public"

AUTH_SECRET="replace-with-a-long-random-secret"

UPLOAD_DRIVER=local
LOCAL_UPLOAD_DIR=public/uploads

EMAIL_PROVIDER=console
EMAIL_FROM="Restaurant <no-reply@example.test>"

PAYMENT_MODE=manual
PAYMENT_PROVIDER=mock

WHATSAPP_PROVIDER=disabled
PUSH_NOTIFICATIONS_ENABLED=false
```

Never commit `.env.local`, real passwords, API keys, private
certificates, or production credentials. `.env.example` must contain
placeholders only.

## 4.3 Local setup commands

The README must provide commands appropriate to the selected package
manager. Example:

``` bash
# Install dependencies
pnpm install

# Create local environment file
cp .env.example .env.local

# Create the PostgreSQL database separately, then configure DATABASE_URL

# Generate ORM client
pnpm prisma generate

# Apply migrations
pnpm prisma migrate dev

# Seed development data
pnpm db:seed

# Start local application
pnpm dev
```

Expected local URL:

``` text
http://localhost:3000
```

Add useful package scripts, such as:

``` json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "typecheck": "tsc --noEmit",
    "db:generate": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "db:deploy": "prisma migrate deploy",
    "db:seed": "tsx prisma/seed.ts",
    "db:studio": "prisma studio",
    "test": "vitest run",
    "test:e2e": "playwright test"
  }
}
```

Adapt scripts to the actual versions of Next.js and tooling selected. Do
not leave invalid or outdated scripts in the final package
configuration.

## 4.4 Local testing data

Create seed data for: - One restaurant and one branch. - Restaurant
profile, operating hours, and service settings. - Admin and
role-specific demo accounts. - Menu categories and sample dishes. -
Variants and add-ons. - Ingredients and recipes. - Suppliers and sample
purchase records. - Floors, sections, and tables. - Reservations. -
Customers. - Orders and order items. - Payment records. - Expenses. -
Employees and attendance. - Sample promotions and website content.

All seed data must be clearly fictional. Include a documented
development-only login list. Never use real customer or employee
personal information in seed data.

Seeders must be safe to rerun or must clearly document whether they
reset data. Production must never run development seeders automatically.

## 4.5 Local upload behavior

-   Local development uploads should be stored in a configurable local
    directory.
-   Store file metadata in PostgreSQL.
-   Validate MIME type, extension, and file size.
-   Generate safe unique filenames.
-   Do not accept arbitrary executable uploads.
-   Document that local uploads are not automatically portable to
    another machine.
-   Keep an adapter/interface so production object storage can be added
    later.

------------------------------------------------------------------------

# 5. User Roles and Permission System

Implement role-based access control (RBAC) with permission checks on the
server, not only hidden navigation items.

## 5.1 Initial roles

1.  Super Admin
2.  Owner
3.  Restaurant Manager
4.  Branch Manager (future-ready)
5.  Cashier
6.  Waiter
7.  Chef / Kitchen Staff
8.  Inventory Manager
9.  Purchase Manager
10. HR Manager
11. Accountant
12. Delivery Staff
13. Customer

## 5.2 Permission examples

  Module/action                     Owner        Manager         Cashier            Waiter               Chef
  ------------------------ -------------- -------------- --------------- ----------------- ------------------
  View dashboard                      Yes            Yes         Limited           Limited       Kitchen view
  Manage website                      Yes       Optional              No                No                 No
  Manage menu                         Yes            Yes              No                No            Limited
  Create POS order                    Yes            Yes             Yes   Assigned orders                 No
  Apply discount             Configurable   Configurable         Limited                No                 No
  Refund payment                      Yes   Configurable   No by default                No                 No
  Manage tables                       Yes            Yes             Yes     Assigned area                 No
  Manage kitchen tickets              Yes            Yes              No       View status                Yes
  Manage inventory                    Yes            Yes              No                No   Consumption view
  View financial reports              Yes   Configurable              No                No                 No
  Manage employees                    Yes   Configurable              No                No                 No
  Manage permissions                  Yes     Restricted              No                No                 No

Create granular permissions such as: - `orders.view` - `orders.create` -
`orders.update` - `orders.cancel` - `orders.refund` -
`orders.apply_discount` - `inventory.view` - `inventory.adjust` -
`finance.view` - `finance.manage` - `employees.manage` -
`website.publish`

Support custom roles and per-user overrides if feasible. Record
sensitive permission changes in audit logs.

------------------------------------------------------------------------

# 6. Public Customer Website

## 6.1 Global website layout

The public website must follow the Grilli theme.

### Top bar

-   Restaurant address/location.
-   Opening hours or current service hours.
-   Contact phone.
-   Contact email.
-   Optional social links.
-   All fields editable in admin.

### Header/navigation

-   Restaurant logo.
-   Home.
-   Menu.
-   About.
-   Our Chefs (optional).
-   Events/News (optional).
-   Contact.
-   Find a Table / Book a Table CTA.
-   Cart indicator.
-   Customer login/profile.
-   Responsive mobile navigation.

### Footer

-   Logo and short description.
-   Address and contact details.
-   Opening hours.
-   Quick navigation.
-   Social media links.
-   Newsletter subscription.
-   Map link/embed configuration.
-   Copyright text.
-   All fields editable in admin.

## 6.2 Homepage sections

Each homepage section must be manageable through the CMS.

1.  Hero slider:
    -   Multiple slides.
    -   Desktop/mobile image.
    -   Heading, subtitle, description.
    -   CTA label and destination.
    -   Active/inactive state.
    -   Display order.
    -   Optional schedule.
2.  Food categories / services:
    -   Category image.
    -   Name and description.
    -   Link to filtered menu.
    -   Visibility and ordering.
3.  About/story:
    -   Heading and rich text.
    -   Image.
    -   CTA.
    -   Optional statistics/highlights.
4.  Featured/special dish:
    -   Select a menu item.
    -   Promotional text.
    -   Original and offer price derived from configured menu/promotion
        rules.
    -   CTA.
5.  Menu preview:
    -   Select categories or dishes to feature.
    -   Display image, name, description, and current price.
    -   Link to full menu.
6.  Testimonials:
    -   Customer display name.
    -   Review text.
    -   Rating.
    -   Optional image.
    -   Approval status.
7.  Restaurant strengths:
    -   Hygiene, fresh environment, skilled chefs, events, or custom
        features.
    -   Icon, heading, description.
8.  Events/news:
    -   Title, image, date, content, publish status.
    -   Optional start/end dates.
9.  Gallery:
    -   Image, caption, category, display order.
10. Newsletter:

-   Email subscription.
-   Consent and unsubscribe handling.

## 6.3 Menu browsing

Customer features: - Browse categories and subcategories. - Search
dishes. - Filter by category, dietary preference, price, and
availability where supported. - View dish image, description, price,
preparation estimate, and labels. - View ingredients and allergen
information. - Select portion/size. - Select optional and mandatory
add-ons. - Add special instructions. - Add items to cart. - See item
availability. - See service-specific availability. - View applicable
discounts. - View estimated preparation time.

Menu item data: - Name, slug, SKU/code. - Description. - Category. -
Images. - Base selling price. - Optional service-specific prices. - Cost
estimate (admin-only). - Variants/portion sizes. - Add-on groups and
options. - Ingredients/allergens. - Preparation time. - Kitchen
station. - Availability schedule. - Dine-in/pickup/delivery
availability. - Active/published status. - Sort order and featured flag.

Do not expose internal ingredient cost, supplier pricing, or profit
margin to customers.

## 6.4 Cart and checkout

-   Add, remove, and update item quantities.
-   Preserve selected variants and add-ons.
-   Validate availability and price again on the server at checkout.
-   Apply valid coupon codes.
-   Calculate tax, service charges, delivery fee, discount, and final
    total transparently.
-   Allow customer notes.
-   Select fulfillment method.
-   Require table/reservation context for applicable dine-in workflows.
-   Require pickup slot for scheduled pickup if enabled.
-   Require delivery address and service-zone validation for delivery.
-   Support guest checkout if enabled by admin.
-   Create an order confirmation page and order reference.
-   Do not mark an order paid until a verified payment result or
    authorized manual payment action is recorded.

## 6.5 Customer account

-   Register/login/logout.
-   Profile and contact information.
-   Saved delivery addresses.
-   Order history.
-   Reservation history.
-   Reorder previous order where items remain available.
-   Saved/favourite dishes.
-   Loyalty points (later phase).
-   Notification preferences.
-   Password reset.
-   Account data/privacy controls.

------------------------------------------------------------------------

# 7. Website CMS and Full Admin Control

The restaurant owner must be able to manage public website content
without editing code.

## 7.1 Branding controls

-   Restaurant name.
-   Logo and alternate logo.
-   Favicon.
-   Brand colors within supported design tokens.
-   Contact information.
-   Address and map link.
-   Social media URLs.
-   Default SEO title and description.
-   Open Graph/social sharing image.
-   Footer content.

## 7.2 Homepage editor

-   Enable/disable sections.
-   Reorder sections.
-   Edit section headings and descriptions.
-   Select images.
-   Change CTA labels and links.
-   Select featured menu items.
-   Set section background/image where supported.
-   Preview draft.
-   Publish/unpublish.
-   Schedule content where supported.

## 7.3 Page management

-   About page.
-   Contact page.
-   Menu page.
-   Reservation page.
-   Events/news pages.
-   Policy pages.
-   Custom static content pages.

Use safe structured content blocks or a controlled rich-text editor. Do
not allow arbitrary unsafe HTML or JavaScript injection.

## 7.4 Publishing workflow

-   Draft.
-   Preview.
-   Published.
-   Scheduled (optional).
-   Archived.

Record who published a change and when. Provide a preview link or admin
preview mode that is not publicly accessible without authorization.

## 7.5 SEO and discoverability

-   Editable page title and meta description.
-   Canonical URL support.
-   Open Graph metadata.
-   Sitemap.
-   Robots configuration.
-   Friendly slugs.
-   Structured data for restaurant and menu content where appropriate.
-   No indexing of private admin, account, or checkout pages.

------------------------------------------------------------------------

# 8. Menu, Pricing, and Availability Management

## 8.1 Categories

-   Create/edit/delete or archive categories.
-   Category name, description, image, slug.
-   Parent category/subcategory.
-   Display order.
-   Active/inactive.
-   Website visibility.
-   Service availability rules.

## 8.2 Dishes

-   Create/edit/archive menu items.
-   Multiple images.
-   Description.
-   Category.
-   SKU.
-   Base price.
-   Tax class.
-   Preparation time.
-   Dietary labels.
-   Allergens.
-   Ingredients display.
-   Kitchen station.
-   Active status.
-   Featured/popular/new flags.

## 8.3 Variants and add-ons

Examples: - Portion: Small, Medium, Large. - Size: Regular, Family. -
Add-ons: Extra cheese, extra sauce, toppings. - Required selection
groups: Choose one drink. - Optional groups: Add extra toppings. -
Minimum and maximum selections. - Price adjustments. - Availability per
option.

Store the exact selected options and price snapshots on the order item.

## 8.4 Service-specific settings

For each menu item/category, admin can configure: - Dine-in enabled. -
Pickup enabled. - Delivery enabled. - Service-specific price override
(optional). - Service-specific availability. - Schedule by weekday and
time. - Temporary sold-out state. - Automatic availability based on
stock (only when explicitly configured and tested).

A dish can be visible but unavailable for ordering. Explain this state
clearly to customers.

------------------------------------------------------------------------

# 9. Service Configuration

The restaurant supports three independent services.

## 9.1 Dine-in

-   Enable/disable.
-   Operating hours.
-   Table booking rules.
-   Walk-in orders.
-   Table QR ordering (optional).
-   Dine-in menu/prices.
-   Service charge rules.
-   Table assignment and waiter assignment.

## 9.2 Pickup / takeaway

-   Enable/disable.
-   Pickup operating hours.
-   Minimum preparation time.
-   Scheduled pickup slots.
-   Maximum orders per slot.
-   Pickup instructions.
-   Pickup status workflow.
-   Pickup-specific menu/pricing/offer settings.

## 9.3 Delivery

-   Enable/disable.
-   Delivery operating hours.
-   Delivery zones/areas.
-   Delivery fee per zone or rule.
-   Minimum order.
-   Estimated delivery time.
-   Maximum delivery distance if using coordinates.
-   Delivery instructions.
-   Delivery staff assignment.
-   Delivery status workflow.
-   Delivery-specific menu/pricing/offer settings.

## 9.4 Operating hours and exceptions

-   Weekly opening hours.
-   Separate service hours.
-   Break periods.
-   Holiday closures.
-   Special opening hours.
-   Temporary service pause.
-   Date-specific exceptions.
-   Timezone configuration.

Prevent checkout/reservations outside valid service hours unless an
authorized admin override exists.

------------------------------------------------------------------------

# 10. Table and Floor Management

## 10.1 Floor/section setup

-   Create floors.
-   Create sections/areas.
-   Create unlimited tables within practical system limits.
-   Table number/name.
-   Seating capacity.
-   Shape: round, square, rectangle, custom.
-   Position and size on a visual floor plan.
-   Active/unavailable state.
-   Optional table description.
-   Assigned default waiter/section.

## 10.2 Visual floor plan

-   Drag-and-drop table placement.
-   Resize and rotate if supported.
-   Save layout.
-   Zoom/pan.
-   Floor/section filters.
-   Status legend.
-   Responsive simplified view on mobile.
-   Prevent overlapping table placement or warn clearly.
-   Do not use a static illustrative floor plan as the actual management
    interface.

## 10.3 Table states

Suggested states: - Available. - Reserved. - Seated/occupied. - Waiting
for order. - Ordering. - Food being served. - Bill requested. - Payment
pending. - Cleaning. - Unavailable.

Keep table status and order status separate. A table may be occupied
while an order is preparing, and an order may be completed while the
table still needs cleaning.

## 10.4 Table operations

-   Assign waiter.
-   Seat walk-in customer.
-   Attach reservation.
-   Start table session.
-   View current orders.
-   Add items to existing order.
-   Transfer order/table session.
-   Merge tables.
-   Split merged tables.
-   Move items between bills if authorized.
-   Record occupancy start/end.
-   Request bill.
-   Close session after settlement.
-   Mark cleaning complete.

All operations must be permission-checked and audited where appropriate.

------------------------------------------------------------------------

# 11. Reservation Management

## 11.1 Customer booking journey

1.  Customer opens reservation page.
2.  Selects date.
3.  Selects preferred time.
4.  Selects guest count.
5.  System checks restaurant opening hours and booking rules.
6.  System finds tables or valid table combinations.
7.  Customer selects a table or seating preference if enabled.
8.  Customer enters name and phone; email may be optional/configurable.
9.  Customer adds special request.
10. Customer reviews booking details.
11. Customer confirms.
12. System creates reservation and sends configured confirmation.
13. Customer can view/cancel/request changes according to policy.

## 11.2 Reservation settings

-   Advance booking window.
-   Minimum notice period.
-   Reservation duration.
-   Cleaning/buffer time.
-   Slot interval.
-   Maximum guests per booking.
-   Maximum bookings per time slot.
-   Table assignment mode: automatic or customer-selectable.
-   Deposit requirement (optional).
-   Cancellation cutoff.
-   No-show policy.
-   Confirmation mode: automatic or admin approval.
-   Booking availability by weekday and time.

## 11.3 Availability and conflict protection

Availability must be calculated on the server using: - Table capacity. -
Existing confirmed/held reservations. - Reservation duration. - Buffer
time. - Opening hours. - Table closures. - Existing occupied sessions. -
Merged table compatibility. - Booking limits.

Prevent double booking using a transaction and appropriate database
constraints/locking strategy. A frontend availability result is not
sufficient protection.

If table merging is supported, ensure a table cannot simultaneously be
assigned to conflicting reservations.

## 11.4 Reservation statuses

-   Pending.
-   Confirmed.
-   Arrived.
-   Seated.
-   Completed.
-   Cancelled.
-   Rejected.
-   No-show.

Keep status history with actor, timestamp, and optional reason.

## 11.5 Admin reservation calendar

Three views: - Daily timeline. - Weekly calendar. - Monthly calendar.

Admin actions: - Create manual reservation. - Edit booking. -
Confirm/reject. - Assign/change table. - Mark arrived/seated. - Mark
completed/no-show. - Cancel with reason. - Search by customer, phone,
date, status, or reference. - View reservation notes and customer
history.

## 11.6 Notifications

-   Confirmation.
-   Reminder.
-   Change notification.
-   Cancellation.
-   Waitlist availability.

Email/WhatsApp integrations must be configurable. In local development,
use console/log or a test provider and clearly show that no real message
was sent.

------------------------------------------------------------------------

# 12. Orders and Order Management

## 12.1 Order channels

-   Website.
-   Customer mobile app.
-   Admin-created order.
-   Physical POS.
-   Waiter/staff order.
-   QR table order (optional).

## 12.2 Order types

-   Dine-in.
-   Pickup.
-   Delivery.

## 12.3 Order data

-   Unique order number/reference.
-   Customer.
-   Channel.
-   Service type.
-   Table/reservation if dine-in.
-   Delivery address/zone if delivery.
-   Pickup slot if pickup.
-   Items and option snapshots.
-   Item notes.
-   Subtotal.
-   Discount.
-   Tax.
-   Service charge.
-   Delivery fee.
-   Grand total.
-   Payment status.
-   Fulfillment status.
-   Assigned staff.
-   Created/updated timestamps.

## 12.4 Order statuses

Use a controlled workflow, for example: - Draft (POS only). - Pending
confirmation. - Confirmed. - Accepted. - Preparing. - Ready. - Out for
delivery (delivery only). - Completed. - Cancelled. - Refunded/partially
refunded as a financial state, not necessarily a fulfillment state.

Do not force every service type through irrelevant statuses. Use
explicit state transition rules.

## 12.5 Order operations

-   View all orders.
-   Filter by service, channel, date, status, payment, and customer.
-   Search by order number/name/phone.
-   Accept/reject where configured.
-   Update preparation status.
-   Add authorized items/changes.
-   Cancel with reason.
-   Print kitchen ticket.
-   Print customer receipt.
-   Record payment.
-   Split payment.
-   Record partial payment.
-   Refund with authorization and reason.
-   Reorder.
-   Export report.

Preserve order and item snapshots so historical records remain accurate
after menu edits.

------------------------------------------------------------------------

# 13. POS (Point of Sale)

A complete physical restaurant POS is required alongside website
ordering.

## 13.1 POS interface

-   Fast product/category navigation.
-   Search dishes.
-   Product images.
-   Variant and add-on selection.
-   Quantity controls.
-   Item notes.
-   Cart summary.
-   Discount controls based on permissions.
-   Tax/service charge calculation.
-   Customer selection or walk-in customer.
-   Service selection.
-   Table selection for dine-in.
-   Pickup/delivery details where applicable.
-   Payment and receipt workflow.

## 13.2 POS operations

-   Create order.
-   Save draft/open ticket.
-   Add items.
-   Remove/edit items with permission and audit.
-   Transfer table/order.
-   Split bill by item or amount.
-   Combine bills where allowed.
-   Apply authorized discount.
-   Accept cash/card/bank/manual payment.
-   Partial payment.
-   Print receipt.
-   Reprint receipt with audit event.
-   Void/cancel with reason.
-   Refund through authorized workflow.

## 13.3 Cash register/shift

-   Open register/shift.
-   Record opening cash.
-   Record cash in/out.
-   Record cash sales.
-   Record cash refunds.
-   Calculate expected cash.
-   Enter counted cash.
-   Show variance.
-   Close shift.
-   Produce shift summary.
-   Require manager approval for configured variance thresholds.

A POS must not silently change financial totals or delete completed
transactions.

------------------------------------------------------------------------

# 14. Kitchen Display System (KDS)

## 14.1 Kitchen tickets

-   Receive accepted orders.
-   Group items by kitchen station.
-   Display order number, channel, table, elapsed time, and notes.
-   Show item quantity and customizations.
-   Highlight priority/delayed tickets.
-   Update item status.
-   Update ticket status.
-   Record ready time.
-   Notify waiter/customer when ready, as configured.

## 14.2 Kitchen stations

Examples: - Grill. - Main kitchen. - Drinks. - Dessert. - Bakery.

Admin can create stations and map menu items to stations.

## 14.3 Preparation states

-   New.
-   Accepted.
-   Preparing.
-   Ready.
-   Served/collected.
-   Cancelled.

Track item-level status for orders containing items from multiple
stations.

------------------------------------------------------------------------

# 15. Inventory and Stock Management

## 15.1 Inventory catalog

Manage: - Ingredients. - Raw materials. - Beverages. - Packaging. -
Cleaning supplies. - Other stock items.

Fields: - Name/code. - Category. - Unit of measure. - Purchase unit. -
Recipe/consumption unit. - Conversion factor. - Minimum stock. - Reorder
quantity. - Current stock (derived from movements/batches). - Average or
batch cost. - Preferred supplier. - Expiry tracking requirement. -
Active status.

## 15.2 Units and conversions

Support units such as: - kg / g. - litre / ml. - piece. - pack. -
bottle. - carton.

Use controlled conversion rules. Do not assume all units can be
converted into one another.

## 15.3 Stock movements

Every stock change must create a movement record: - Purchase receipt. -
Sale consumption. - Wastage. - Damage. - Supplier return. - Customer
return (only when stock is genuinely reusable). - Manual adjustment. -
Stock count reconciliation. - Transfer between locations (future).

Movement fields: - Item. - Quantity and unit. - Movement type. -
Reference/source. - Unit cost where relevant. - Batch/expiry where
applicable. - Actor. - Timestamp. - Reason/notes.

Do not let users edit current stock directly without generating an
auditable adjustment movement.

## 15.4 Stock alerts

-   Low stock.
-   Out of stock.
-   Expiring soon.
-   Expired batch.
-   Unusual wastage.
-   Reorder suggestions.

Alert thresholds are configurable per item.

## 15.5 Stock counting

-   Create stock count session.
-   Capture counted quantities.
-   Compare expected and counted stock.
-   Show variance.
-   Require authorized approval.
-   Generate adjustment movements.
-   Preserve count history.

## 15.6 Wastage

-   Record item, quantity, reason, date, employee, and optional image.
-   Reasons: expired, damaged, over-prepared, spoiled, spillage, other.
-   Calculate estimated wastage cost.
-   Include in reports.
-   Require approval above configurable thresholds.

------------------------------------------------------------------------

# 16. Recipe and Food Cost Management

## 16.1 Recipe builder

Each menu item can have: - Recipe name/version. - Ingredient lines. -
Quantity per serving or batch. - Unit. - Preparation instructions. -
Preparation time. - Yield/servings. - Optional sub-recipes. - Effective
date. - Active version.

## 16.2 Cost calculation

Calculate: - Ingredient cost. - Packaging cost if applicable. - Total
recipe/batch cost. - Cost per serving. - Selling price. - Estimated
gross margin. - Food-cost percentage.

Use current or selected costing method and make it clear in reports.
Historical order cost should not be silently recalculated when
ingredient purchase prices change.

## 16.3 Automatic consumption

When an order reaches the configured stock-deduction point: - Resolve
recipe for each sold item. - Apply portion/variant/add-on ingredient
rules. - Calculate ingredient quantities. - Create stock consumption
movements. - Record source order and item. - Prevent duplicate
deductions through idempotency keys or unique source references.

The restaurant must choose whether deduction occurs on order acceptance,
preparation start, or completion. Make this a setting and document the
selected behavior. For the initial release, use a consistent rule and
test cancellation/refund handling.

If an order is cancelled after stock consumption, create compensating
stock movements only where ingredients are actually recoverable. Do not
automatically return prepared/perishable ingredients to usable stock.

------------------------------------------------------------------------

# 17. Purchase and Supplier Management

## 17.1 Suppliers

-   Supplier name.
-   Contact person.
-   Phone/email.
-   Address.
-   Tax/registration information if relevant.
-   Payment terms.
-   Notes.
-   Active status.
-   Supplied items.

## 17.2 Purchase orders

-   Create purchase order.
-   Add items and quantities.
-   Record expected cost.
-   Select supplier.
-   Expected delivery date.
-   Approval workflow.
-   Draft/sent/partially received/received/cancelled statuses.
-   Print/export purchase order.

## 17.3 Goods receiving

-   Receive full or partial delivery.
-   Record actual quantities.
-   Record batch and expiry.
-   Record unit cost.
-   Record damaged/short quantities.
-   Create stock movements only for accepted received quantities.
-   Link receipt to purchase order and invoice.

## 17.4 Supplier invoices and payments

-   Invoice number/date.
-   Supplier.
-   Linked purchase/receipt.
-   Amount and tax.
-   Due date.
-   Paid amount.
-   Outstanding amount.
-   Payment history.
-   Supplier returns/credit notes.

Avoid double-counting a purchase as both an expense and inventory cost
in financial reporting. Accounting treatment must be consistent.

------------------------------------------------------------------------

# 18. Finance and Accounting

## 18.1 Income

-   Sales by service.
-   Sales by channel.
-   Sales by payment method.
-   Discounts.
-   Tax collected.
-   Service charges.
-   Delivery fees.
-   Refunds.
-   Other income.

## 18.2 Expenses

-   Rent.
-   Utilities.
-   Salaries.
-   Purchases/consumables.
-   Maintenance.
-   Marketing.
-   Delivery.
-   Internet/telephone.
-   Other configurable categories.

## 18.3 Accounts and transactions

-   Cash account.
-   Bank account.
-   Other configured payment accounts.
-   Cash deposits/withdrawals.
-   Transfers.
-   Income/expense transactions.
-   Linked order/payment/purchase/payroll references.
-   Transaction notes and attachments.

## 18.4 Financial reports

-   Daily sales summary.
-   Income vs expenses.
-   Profit and loss.
-   Cash flow.
-   Payment method summary.
-   Outstanding customer balances.
-   Supplier payables.
-   Payroll expenses.
-   Tax summary.
-   Discount/refund summary.

Clearly distinguish: - Revenue. - Cash received. - Outstanding
receivables. - Inventory purchases. - Cost of goods sold. - Operating
expenses. - Gross profit. - Net profit.

Do not label total sales minus all purchases as net profit without a
defined accounting method. Financial reports must document their
calculation assumptions.

## 18.5 Financial controls

-   No silent deletion of posted transactions.
-   Corrections through reversal/adjustment records.
-   Audit trail for refunds and manual changes.
-   Period/date filters.
-   Permission restrictions.
-   Reconciliation reports.
-   Decimal precision and currency formatting.

------------------------------------------------------------------------

# 19. Employee Management, Attendance, and Payroll

## 19.1 Employee profiles

-   Employee ID.
-   Name.
-   Contact details.
-   Address (restricted access).
-   Department.
-   Designation.
-   Joining date.
-   Employment status.
-   Emergency contact (restricted).
-   Salary structure.
-   Assigned user account/role where applicable.
-   Documents.

Protect personal and payroll data with strict permissions.

## 19.2 Departments

Examples: - Management. - Front of house. - Kitchen. - Inventory. -
Delivery. - Finance. - HR.

## 19.3 Attendance

-   Check-in/check-out.
-   Manual attendance entry with reason.
-   Shift assignment.
-   Late arrival.
-   Early departure.
-   Absence.
-   Break tracking if required.
-   Working hour calculation.
-   Attendance correction approval.
-   Attendance reports.

## 19.4 Leave management

-   Leave types.
-   Leave request.
-   Approval/rejection.
-   Leave balance where configured.
-   Holidays.
-   Weekly offs.
-   Leave history.

## 19.5 Payroll

-   Monthly/basic salary.
-   Allowances.
-   Overtime.
-   Advances.
-   Deductions.
-   Bonuses.
-   Unpaid leave adjustments.
-   Net payable.
-   Payroll approval.
-   Payment record.
-   Salary slip.
-   Payroll history.

Payroll must be generated from an explicit payroll period and preserve
the calculation breakdown. Do not silently recalculate previously paid
payroll.

------------------------------------------------------------------------

# 20. Customer Management and Loyalty

## 20.1 Customer profiles

-   Name.
-   Phone.
-   Email.
-   Saved addresses.
-   Order history.
-   Reservation history.
-   Preferences.
-   Notes with restricted staff access.
-   Customer status.

## 20.2 Loyalty (later phase)

-   Points earning rules.
-   Redemption rules.
-   Expiry rules.
-   Membership tiers.
-   Reward history.
-   Manual adjustments with audit.
-   Coupon integration.

## 20.3 Feedback

-   Rating.
-   Review text.
-   Linked order (optional).
-   Moderation/approval.
-   Published/unpublished.
-   Admin response (optional).

Do not publish private customer details without consent.

------------------------------------------------------------------------

# 21. Delivery Management

-   Delivery zones/areas.
-   Zone-based fees.
-   Minimum order.
-   Estimated delivery time.
-   Delivery hours.
-   Delivery staff profiles.
-   Assign order to driver.
-   Dispatch status.
-   Out-for-delivery status.
-   Delivered confirmation.
-   Failed delivery reason.
-   Customer contact/address.
-   Delivery performance report.

Live map tracking is an optional later integration and must not be
simulated as real tracking.

------------------------------------------------------------------------

# 22. Promotions and Marketing

-   Percentage discount.
-   Fixed discount.
-   Coupon code.
-   BOGO offer.
-   Category-specific offer.
-   Item-specific offer.
-   Minimum order amount.
-   Maximum discount.
-   Usage limit.
-   Per-customer limit.
-   Start/end date.
-   Weekday/time restrictions.
-   Service-specific restrictions.
-   Customer segment restrictions (future).
-   Promotional banners.
-   Featured items.
-   Newsletter subscriptions.

Server must validate promotion eligibility and calculate the discount.
Do not trust totals supplied by the browser.

------------------------------------------------------------------------

# 23. Reports and Analytics

Provide date-range filters, branch/service/channel filters where
applicable, pagination, export, and clear calculation definitions.

Reports: 1. Sales summary. 2. Sales by day/week/month. 3. Sales by
service. 4. Sales by channel. 5. Sales by category. 6. Sales by menu
item. 7. Best-selling items. 8. Low-performing items. 9. Discounts and
coupons. 10. Refunds and cancellations. 11. Payment methods. 12. Cash
register closing. 13. Expenses by category. 14. Profit and loss. 15.
Food cost and gross margin. 16. Ingredient consumption. 17. Inventory
valuation. 18. Stock movement. 19. Wastage. 20. Expiry. 21. Purchase
history. 22. Supplier outstanding. 23. Employee attendance. 24. Payroll.
25. Reservation volume/no-show. 26. Table utilization. 27. Delivery
performance. 28. Customer repeat-order trends.

Dashboard charts must be backed by database queries. Show the selected
date range and data freshness. Use empty states when no data exists.

------------------------------------------------------------------------

# 24. Restaurant Knowledge Base

Create an internal knowledge base for operational information.

Content types: - Restaurant policies. - Standard operating procedures. -
Opening/closing checklists. - Food safety procedures. - Emergency
information. - Important contact numbers. - Supplier/vendor
information. - Equipment instructions. - Maintenance procedures. - Staff
instructions. - Documents and agreements.

Features: - Categories. - Search. - File attachments. - Draft/published
status. - Access restrictions by role. - Version/update history. -
Author and last-updated date.

Do not expose internal documents to public website visitors.

------------------------------------------------------------------------

# 25. Notifications and Communication

Notification events may include: - New online order. - New
reservation. - Reservation confirmation/reminder. - Order accepted. -
Order ready. - Delivery dispatched. - Low stock. - Expiring stock. -
Purchase approval. - Supplier payment due. - Employee leave request. -
Payroll approval. - Cash register variance.

Channels: - In-app notifications. - Email. - WhatsApp (integration
subject to provider/account). - Mobile push notifications.

Requirements: - Notification templates configurable by admin. -
Enable/disable per event/channel. - Delivery status and error logging. -
Retry strategy for transient failures. - No duplicate notifications for
retried events. - Local development should log simulated messages
instead of sending real messages.

------------------------------------------------------------------------

# 26. Security, Privacy, and Audit

-   Secure password hashing.
-   Session protection.
-   CSRF protection where applicable.
-   Rate limiting for login and public forms.
-   Server-side role/permission checks.
-   Input validation and output escaping.
-   Secure file upload handling.
-   Secrets only in environment variables.
-   Least-privilege database credentials.
-   Audit log for important operations.
-   Login/activity history.
-   Secure password reset.
-   Optional multi-factor authentication in a later phase.
-   Customer data access controls.
-   Payroll and financial data restrictions.
-   No sensitive values in logs.
-   Backup and restore documentation.

Audit events should include actor, action, entity type/id, timestamp,
and relevant before/after values where safe. Never log passwords,
tokens, or full payment credentials.

------------------------------------------------------------------------

# 27. API Design

Use versioned API routes, for example:

``` text
/api/v1/auth/*
/api/v1/public/restaurant
/api/v1/public/pages/*
/api/v1/public/menu/*
/api/v1/public/availability/*
/api/v1/public/reservations
/api/v1/public/orders
/api/v1/customer/*
/api/v1/admin/dashboard/*
/api/v1/admin/menu/*
/api/v1/admin/orders/*
/api/v1/admin/pos/*
/api/v1/admin/tables/*
/api/v1/admin/reservations/*
/api/v1/admin/inventory/*
/api/v1/admin/recipes/*
/api/v1/admin/purchases/*
/api/v1/admin/suppliers/*
/api/v1/admin/employees/*
/api/v1/admin/payroll/*
/api/v1/admin/finance/*
/api/v1/admin/reports/*
/api/v1/admin/settings/*
```

API requirements: - Consistent response structure. - Proper HTTP status
codes. - Server validation. - Authorization. - Pagination metadata. -
Filtering and sorting. - Request correlation IDs. - Idempotency for
critical create/payment operations. - OpenAPI documentation. - Do not
expose internal stack traces to clients.

------------------------------------------------------------------------

# 28. Core Database Domain Model

The final schema must be produced as migrations and documented ERD. The
following is the minimum domain inventory; exact columns and
relationships should be finalized during implementation.

## 28.1 Organization and settings

-   restaurants
-   branches
-   restaurant_settings
-   service_settings
-   service_hours
-   special_hours
-   tax_rules
-   fee_rules

## 28.2 Authentication and access

-   users
-   roles
-   permissions
-   role_permissions
-   user_roles
-   user_permission_overrides
-   sessions
-   audit_logs

## 28.3 Website CMS

-   website_settings
-   pages
-   page_sections
-   hero_slides
-   banners
-   gallery_items
-   testimonials
-   events
-   navigation_items
-   newsletter_subscribers
-   media_assets

## 28.4 Menu

-   menu_categories
-   menu_items
-   menu_item_images
-   menu_item_services
-   menu_item_schedules
-   menu_variants
-   addon_groups
-   addon_options
-   menu_item_addon_groups
-   allergens
-   menu_item_allergens
-   dietary_tags
-   menu_item_tags

## 28.5 Tables and reservations

-   floors
-   table_sections
-   restaurant_tables
-   table_layouts
-   table_sessions
-   table_session_tables
-   reservations
-   reservation_tables
-   reservation_status_history
-   waitlist_entries

## 28.6 Customers and orders

-   customers
-   customer_addresses
-   customer_preferences
-   orders
-   order_items
-   order_item_addons
-   order_status_history
-   order_notes
-   order_discounts
-   coupons
-   coupon_redemptions

## 28.7 Payments and POS

-   payment_methods
-   payments
-   payment_allocations
-   refunds
-   cash_registers
-   register_shifts
-   cash_movements
-   receipts

## 28.8 Kitchen

-   kitchen_stations
-   menu_item_stations
-   kitchen_tickets
-   kitchen_ticket_items
-   preparation_status_history

## 28.9 Inventory and recipes

-   inventory_categories
-   units
-   unit_conversions
-   inventory_items
-   inventory_batches
-   stock_movements
-   stock_counts
-   stock_count_items
-   wastage_records
-   recipes
-   recipe_versions
-   recipe_ingredients
-   menu_item_recipes

## 28.10 Purchasing

-   suppliers
-   supplier_items
-   purchase_orders
-   purchase_order_items
-   goods_receipts
-   goods_receipt_items
-   supplier_invoices
-   supplier_invoice_items
-   supplier_payments
-   supplier_returns

## 28.11 Employees and payroll

-   departments
-   employees
-   employee_documents
-   shifts
-   employee_shift_assignments
-   attendance_records
-   leave_types
-   leave_requests
-   holidays
-   salary_structures
-   payroll_periods
-   payrolls
-   payroll_items
-   salary_payments
-   employee_advances

## 28.12 Finance

-   accounts
-   expense_categories
-   expenses
-   financial_transactions
-   transaction_allocations
-   accounting_periods
-   journal_entries (if double-entry accounting is implemented)

## 28.13 Delivery, loyalty, and communication

-   delivery_zones
-   delivery_assignments
-   loyalty_accounts
-   loyalty_transactions
-   reviews
-   notifications
-   notification_templates
-   notification_logs
-   knowledge_categories
-   knowledge_articles
-   knowledge_attachments

## 28.14 Data integrity rules

-   Use primary keys and foreign keys.
-   Add unique constraints for business identifiers within their scope.
-   Add indexes for order number, phone, status, date, foreign keys, and
    common report filters.
-   Use `NUMERIC` for monetary values and precise quantities where
    needed.
-   Store currency code with financial records if multiple currencies
    may be supported.
-   Preserve historical snapshots for order item names, prices, options,
    taxes, and discounts.
-   Use explicit status enums or validated state fields.
-   Use created/updated timestamps and actor IDs where appropriate.
-   Use transactions for related writes.
-   Use idempotency for order/payment/stock side effects.
-   Avoid storing calculated current stock as the only source of truth;
    derive it from movements or maintain a reconciled cached balance.
-   Keep a consistent deletion/archive policy.

------------------------------------------------------------------------

# 29. Critical Business Workflows

## 29.1 Website order workflow

1.  Customer selects service.
2.  Customer browses current service-eligible menu.
3.  Customer adds configured variants/add-ons.
4.  Server recalculates prices and availability.
5.  Customer submits checkout.
6.  Server validates service hours, delivery zone/table context,
    promotion, and stock policy.
7.  Create order and order items in a database transaction.
8.  Create payment intent/record according to payment method.
9.  Send accepted order to POS/order queue and kitchen according to
    configured acceptance workflow.
10. Record stock consumption at the configured deduction point.
11. Update order and customer views.
12. Notify relevant staff/customer.

## 29.2 Reservation workflow

1.  Customer selects date, time, and party size.
2.  Server calculates valid availability.
3.  Customer submits selected option and contact details.
4.  Server rechecks availability inside a transaction.
5.  Reserve table allocation and create reservation.
6.  Generate unique reference.
7.  Send confirmation or pending notification.
8.  Admin can manage arrival, seating, completion, cancellation, and
    no-show.

## 29.3 Purchase-to-stock workflow

1.  Create purchase order.
2.  Approve/send if approval is enabled.
3.  Receive full/partial delivery.
4.  Record accepted quantities, cost, batch, and expiry.
5.  Create stock movement.
6.  Link supplier invoice.
7.  Record supplier payment.
8.  Update outstanding balance and reports.

## 29.4 Sale-to-inventory workflow

1.  Order reaches configured deduction state.
2.  Resolve recipe and selected modifiers.
3.  Calculate ingredient usage.
4.  Create stock movements linked to order item.
5.  Prevent duplicate processing.
6.  If cancelled/refunded, follow explicit recovery/compensation rules.
7.  Show low-stock alerts and updated stock reports.

## 29.5 End-of-shift workflow

1.  Cashier opens register.
2.  Record opening cash.
3.  Process orders/payments/refunds.
4.  Record cash in/out.
5.  Count physical cash.
6.  Compare expected and counted cash.
7.  Record variance and reason.
8.  Manager reviews if required.
9.  Close shift and generate summary.

------------------------------------------------------------------------

# 30. Dashboard Requirements

The dashboard should provide a useful operational overview, not merely
decorative charts.

## 30.1 KPI cards

-   Today's gross sales.
-   Today's net sales/refunds.
-   Today's expenses (based on posted expense records).
-   Orders count.
-   Average order value.
-   Pending orders.
-   Active reservations.
-   Occupied/available tables.
-   Low-stock item count.
-   Pending supplier/customer payments.

## 30.2 Charts

-   Sales over time.
-   Sales by service.
-   Sales by payment method.
-   Top-selling items.
-   Expense categories.
-   Revenue vs expense trend.

## 30.3 Operational panels

-   Live/recent orders.
-   Upcoming reservations.
-   Kitchen delays.
-   Low-stock alerts.
-   Expiring inventory.
-   Employee attendance.
-   Pending approvals.
-   Register/shift status.

## 30.4 Dashboard filters

-   Today.
-   Yesterday.
-   This week.
-   This month.
-   Custom date range.
-   Service.
-   Order channel.

All dashboard metrics must be calculated from actual persisted records.
Display loading, empty, and error states. Never present hardcoded sample
figures as live metrics.

------------------------------------------------------------------------

# 31. Mobile Application Requirements

The mobile application is a planned client of the same backend.

## 31.1 Customer app

-   Onboarding.
-   Register/login.
-   Restaurant home.
-   Menu/category browsing.
-   Search and filters.
-   Dish detail/customization.
-   Cart and checkout.
-   Dine-in/pickup/delivery selection.
-   Table reservation.
-   Payment.
-   Order status tracking.
-   Order history.
-   Saved addresses.
-   Profile.
-   Notifications.
-   Favourites.
-   Loyalty (later phase).

## 31.2 Staff app

-   Secure staff login.
-   Role-specific home.
-   Attendance.
-   Assigned tables.
-   Orders.
-   Kitchen status (role permitting).
-   Waiter notifications.
-   Delivery assignments.
-   Shift information.
-   Internal announcements.
-   Profile.

## 31.3 Mobile implementation rules

-   Consume the same API and permission system.
-   Never duplicate pricing or stock business logic in the mobile
    client.
-   Use secure token/session storage.
-   Handle expired sessions.
-   Handle slow/lost network connections.
-   Provide clear loading/error/retry states.
-   Push notifications require explicit device registration and provider
    setup.
-   Build mobile after core API contracts and web workflows are stable.

------------------------------------------------------------------------

# 32. Testing Strategy and Acceptance Criteria

## 32.1 Test layers

-   Unit tests for calculations and domain services.
-   Integration tests for database workflows.
-   API tests for validation and permissions.
-   End-to-end tests for critical user journeys.
-   Responsive UI checks.
-   Manual local testing with seeded data.

## 32.2 Critical scenarios

1.  Customer can browse menu and see current prices.
2.  Admin updates a dish price and public menu reflects it.
3.  Customer cannot order an unavailable item.
4.  Customer can place pickup order.
5.  Customer can place delivery order inside an allowed zone.
6.  Customer can book an available table.
7.  Two concurrent requests cannot reserve the same table/time.
8.  Admin can create a manual reservation.
9.  POS can create a dine-in order.
10. Kitchen receives valid tickets.
11. Authorized staff can update preparation status.
12. Sale creates correct ingredient consumption once.
13. Duplicate processing does not deduct stock twice.
14. Purchase receipt increases stock correctly.
15. Wastage decreases stock and appears in reports.
16. Payment and refund records reconcile correctly.
17. Unauthorized users cannot access restricted modules or APIs.
18. Payroll is visible only to authorized roles.
19. CMS changes appear on the public website after publishing.
20. Application can be installed, migrated, seeded, and run locally from
    documented steps.

## 32.3 Definition of done for a module

A module is not complete until it has: - Database schema/migration. -
Server-side validation. - Permission checks. - Functional
create/read/update/archive flows as appropriate. -
Search/filter/pagination where needed. - Loading/empty/error/success
states. - Audit trail for sensitive operations. - Tests for critical
rules. - Responsive UI. - Local seed/demo data where useful. -
Documentation.

------------------------------------------------------------------------

# 33. Development Phases and Priorities

Build in vertical, testable slices. Do not attempt to build all screens
with placeholder data first.

## Phase 1 --- Foundation

-   Repository and local setup.
-   PostgreSQL and ORM.
-   Migrations and seed system.
-   Authentication.
-   RBAC.
-   Restaurant profile/settings.
-   Admin layout and navigation.
-   Shared design tokens.
-   Error handling and logging.

**Exit criteria:** A developer can run the project locally, sign in with
a seeded admin account, and access protected dashboard routes.

## Phase 2 --- Public website and CMS

-   Grilli-based homepage.
-   Menu and About pages.
-   Contact page.
-   CMS controls.
-   Branding.
-   Hero slides and sections.
-   Menu categories/items.
-   Image management.
-   Preview and publish.

**Exit criteria:** Admin can manage content and menu without editing
code; public website renders the saved content.

## Phase 3 --- Services, tables, and reservations

-   Service settings and hours.
-   Floors, sections, tables.
-   Visual floor plan.
-   Availability service.
-   Customer booking.
-   Admin booking.
-   Calendar views.
-   Reservation notifications/logging.

**Exit criteria:** Online and manual reservations work and conflicting
bookings are prevented.

## Phase 4 --- Orders and POS

-   Cart and checkout.
-   Order lifecycle.
-   Customer order history.
-   POS.
-   Cash register.
-   Payments and receipts.
-   Discounts and refunds.
-   Order list and filters.

**Exit criteria:** Website and POS create orders in the same system with
correct totals and payment records.

## Phase 5 --- Kitchen

-   Kitchen stations.
-   KDS.
-   Ticket workflow.
-   Item-level preparation.
-   Ready notifications.

**Exit criteria:** Valid orders flow to the kitchen and staff can update
their status.

## Phase 6 --- Inventory, recipes, and purchasing

-   Inventory catalog.
-   Units/conversions.
-   Recipe builder.
-   Stock movements.
-   Automatic consumption.
-   Suppliers.
-   Purchase orders.
-   Goods receiving.
-   Wastage and stock counts.

**Exit criteria:** Purchases and sales create traceable stock movements
with no duplicate deductions.

## Phase 7 --- Employees and finance

-   Employees.
-   Shifts and attendance.
-   Leaves.
-   Payroll.
-   Expenses.
-   Accounts and transactions.
-   Financial reports.

**Exit criteria:** Authorized users can manage attendance/payroll and
reconcile basic income/expense records.

## Phase 8 --- Customer, delivery, and marketing

-   Customer CRM.
-   Delivery zones/dispatch.
-   Promotions/coupons.
-   Reviews.
-   Loyalty foundation.
-   Newsletter and notification integrations.

**Exit criteria:** Customer service and delivery workflows operate
end-to-end.

## Phase 9 --- Reports and knowledge base

-   Operational reports.
-   Inventory reports.
-   Financial reports.
-   Employee reports.
-   Knowledge base.
-   Export functionality.

## Phase 10 --- Mobile apps

-   API stabilization.
-   Customer app.
-   Staff app.
-   Push notifications.
-   Mobile testing.

## Phase 11 --- Production readiness

-   Security review.
-   Performance testing.
-   Backup/restore.
-   Production storage.
-   Payment/email/WhatsApp provider setup.
-   Monitoring.
-   Deployment documentation.

------------------------------------------------------------------------

# 34. Non-Functional Requirements

## Performance

-   Optimize images and fonts.
-   Paginate large datasets.
-   Avoid unnecessary client-side data fetching.
-   Add database indexes based on query patterns.
-   Avoid N+1 database queries.
-   Use caching only where invalidation is understood.
-   Keep checkout, reservation, and POS workflows responsive.

## Reliability

-   Use transactions for multi-record workflows.
-   Use idempotency for repeatable requests.
-   Handle provider failures gracefully.
-   Keep a clear audit trail.
-   Provide backup and restore instructions.

## Accessibility

-   Semantic HTML.
-   Keyboard-accessible navigation.
-   Form labels and useful error messages.
-   Focus indicators.
-   Appropriate contrast.
-   Alt text.
-   Reduced-motion support.

## Maintainability

-   Modular domain services.
-   Shared types/contracts.
-   Consistent naming.
-   Documented environment variables.
-   Database migrations.
-   Automated tests.
-   No unexplained business logic in UI components.

------------------------------------------------------------------------

# 35. Explicit Out-of-Scope Items for Initial Release

These may be added later but must not block the initial local testing
system:

-   Multi-branch live operations (database should be ready for it).
-   Franchise management.
-   Third-party marketplace integrations.
-   Advanced accounting/general ledger unless specifically scoped.
-   Live GPS delivery tracking.
-   AI demand forecasting.
-   Automated supplier ordering.
-   Complex loyalty tiers.
-   Biometric attendance.
-   Hardware-specific printer integrations beyond a basic print-friendly
    receipt.
-   Production payment gateway credentials.
-   Production WhatsApp provider credentials.

Do not present an out-of-scope integration as working functionality.

------------------------------------------------------------------------

# 36. Implementation Rules for AI Coding Agents and Developers

When using this document to implement the system:

1.  Read this entire `project.md` before making architectural decisions.
2.  Inspect the existing repository before changing files.
3.  Preserve existing working functionality unless a change is necessary
    and documented.
4.  Use the supplied Grilli theme as the public website design
    reference.
5.  Do not redesign the public website into a generic SaaS template.
6.  Build the admin dashboard as a separate, practical operational
    interface.
7.  Keep all public website content editable through admin CMS controls.
8.  Do not hardcode restaurant name, contact details, hours, menu,
    prices, images, or promotional content in public page components.
9.  Use PostgreSQL as the real source of truth, including during local
    testing.
10. Do not use localStorage or static JSON as the permanent database for
    orders, reservations, payments, inventory, or employees.
11. Demo/seed data is allowed only as persisted development data and
    must be clearly identified.
12. Do not build decorative buttons that do nothing.
13. Do not use fake analytics values in completed dashboard modules.
14. Enforce permissions in server-side code and API routes.
15. Recalculate prices, taxes, discounts, fees, and availability on the
    server.
16. Use transactions for reservations, orders, payments, and stock
    movements.
17. Preserve historical prices and order snapshots.
18. Never silently delete posted financial records.
19. Add tests for business rules before declaring a critical workflow
    complete.
20. Keep `.env.local` and secrets out of version control.
21. Ensure the project can be installed and run locally using the
    README.
22. Update documentation when commands, schema, or architecture change.
23. Work phase by phase and report completed, incomplete, and blocked
    items honestly.
24. Before implementing a large phase, provide a concise implementation
    plan and identify dependencies.
25. Do not claim a feature is complete unless it works end-to-end
    against PostgreSQL.

## Required implementation handoff after each phase

Provide: - Files/modules created or changed. - Database migrations
added. - Environment variables required. - Commands to run. - Seed/demo
accounts affected. - Features that work. - Known limitations. - Tests
run and their results. - Next recommended phase.

------------------------------------------------------------------------

# 37. First Development Milestone

The first implementation task is **Phase 1: Foundation**, not the entire
RMS at once.

Deliverables: 1. Inspect the existing project and preserve usable theme
assets. 2. Initialize or correct the Next.js TypeScript application. 3.
Configure PostgreSQL and ORM. 4. Create initial migrations. 5. Create
restaurant, user, role, and permission foundations. 6. Implement secure
authentication. 7. Implement protected admin layout and navigation. 8.
Create a seeded development Super Admin. 9. Create `.env.example`. 10.
Create a complete README with local setup commands. 11. Verify the
application runs at `http://localhost:3000`. 12. Verify migrations and
seed command work from a clean local database.

**Do not begin Phase 2 until Phase 1 has been tested successfully.**

------------------------------------------------------------------------

# 38. Project Success Definition

The RMS will be considered successful when:

-   The public website follows the Grilli theme and works responsively.
-   The owner can manage branding, homepage sections, menu, prices,
    hours, services, and promotions from admin.
-   Customers can browse and order food for dine-in, pickup, and
    delivery.
-   Customers can reserve tables online.
-   Admin can manage reservations manually and through calendar views.
-   Admin/staff can operate tables, POS, and kitchen workflows.
-   Inventory consumption is connected to recipes and sales.
-   Purchases and supplier balances are traceable.
-   Employee attendance and payroll are manageable.
-   Finance and reports use real persisted records.
-   Customer and staff mobile apps can use the same backend.
-   Access is controlled by roles and permissions.
-   Critical operations are auditable and protected against duplicate
    processing.
-   The full web application can be installed, migrated, seeded, and run
    locally using documented commands.

------------------------------------------------------------------------

**End of master project specification.**
