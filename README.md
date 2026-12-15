<div align="center">

# SOTTO

**A premium audio storefront with real-time 3D product staging.**

Every product in the catalogue is modelled procedurally in three.js. The same models render the shop's product photography and turn live on the product page and the home page.

![Version](https://img.shields.io/badge/version-0.5.0-2456d6)
![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-R3F_9-000000?logo=threedotjs&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2d3748?logo=prisma&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-test_mode-635bff?logo=stripe&logoColor=white)

</div>

![The SOTTO home page: a live 3D hero of the Sotto One headphones on a technical-drawing sheet](docs/screenshots/home.webp)

> [!NOTE]
> SOTTO is a fictional brand and a demo store. Payments run through a built-in demo flow (or Stripe in test mode), no order is ever fulfilled, and every product, customer, review and order in the seed data is generated.

## Contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Environment variables](#environment-variables)
- [3D: live views and product imagery](#3d-live-views-and-product-imagery)
- [Accessibility and performance](#accessibility-and-performance)
- [Project structure](#project-structure)
- [Branches, commits and releases](#branches-commits-and-releases)
- [Testing](#testing)
- [Known issues](#known-issues)
- [Roadmap](#roadmap)

## Overview

SOTTO sells headphones, earbuds, speakers, hi-fi and accessories from five fictional houses: Sotto, Nordhavn, Okuri, Calder and Halde. It is a complete, full-stack store:

- **Storefront**: a home page with a live 3D hero, a turntable that turns once round as you scroll and headphones that come apart into a parts drawing, shop and category listings with filters, collections, search, product pages with a live 3D viewer, cart, checkout, order confirmation and tracking, a wishlist, a customer account, and help and content pages.
- **Commerce**: carts and wishlists for guests and signed-in customers (merged at sign-in), coupons, shipping methods, tax, checkout through Stripe (test mode) or a demo payment flow, order tracking and cancellation, and transactional email.
- **Admin**: a dashboard with sales figures and a daily revenue chart, and the work of running the store: orders from payment to delivery (cancellations and refunds included), products and stock with pictures rendered on the product's own sheet, categories, coupons, customers, review moderation, the contact inbox and the newsletter list. In Settings, the store's whole appearance can change, from six ready templates down to a single colour or type size, and the store can dress up for seven holidays. Each staff account holds a role, one of seven presets or one built from 42 permissions, and sees only the areas and controls that role allows; every change to accounts and roles is kept in an audit log.
- **Seasons**: Tết, Mid-Autumn, Christmas, New Year, Valentine's Day, Halloween and Black Friday, each with an effect drawn over the page, a line in the announcement bar and an optional accent colour. The lunar holidays follow the Vietnamese calendar.
- **3D**: a studio stage with physically based materials and procedural models for nine product families, driven by a typed descriptor. A headless render route produces every catalogue image from the same models, and the admin renders a new product's pictures in the browser. Live views turn all the way round, take products apart on scroll and start without freezing the page.
- **Data**: SQLite for local development or PostgreSQL for hosting, chosen by `DATABASE_URL`, with rate limits shared by every server instance.

**Design direction, "Measured sound":** the store reads like a technical drawing sheet. Warm stone surfaces (`#dfdedb`), ink type (`#26251e`) and a single blueprint-blue accent (`#2456d6`) are set in Reddit Sans and Reddit Mono. Sheet rules, figure labels, crop marks, dimension lines and numbered annotations carry the product story. It is the first of the six appearance templates, and the admin can switch to another or change any of its tokens.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/shop.webp" alt="The shop listing with filter chips, sorting and product cards"><br><sub><b>Shop</b>: filter chips, sorting and cards with colour swatches</sub></td>
    <td width="50%"><img src="docs/screenshots/product.webp" alt="The Sotto One product page with its gallery and buying column"><br><sub><b>Product page</b>: rendered gallery, variants and stock</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/product-3d.webp" alt="The live 3D viewer open on the Nordhavn B2 speakers"><br><sub><b>Live 3D viewer</b>: orbit, explode and switch colourways</sub></td>
    <td width="50%"><img src="docs/screenshots/about.webp" alt="The studio page drawn as a technical sheet"><br><sub><b>Studio page</b>: the brand story as a drawing sheet</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/account.webp" alt="The customer account overview with recent orders"><br><sub><b>Account</b>: overview, orders, addresses and settings</sub></td>
    <td width="50%"><img src="docs/screenshots/admin-dashboard.webp" alt="The admin overview with revenue, orders and work waiting"><br><sub><b>Admin overview</b>: revenue, orders and the work waiting</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/admin-orders.webp" alt="The admin order list with status filters"><br><sub><b>Admin orders</b>: filter, open and move orders through their states</sub></td>
    <td width="50%"><img src="docs/screenshots/admin-products.webp" alt="The admin product list with stock and status"><br><sub><b>Admin products</b>: catalogue, stock and publishing</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-home.webp" alt="The home page on a phone" width="260">&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-product.webp" alt="The Calder Can product page on a phone" width="260"><br>
  <sub><b>On a phone</b>: the home page and a product page at 390 px</sub>
</p>

## Features

| Area | What is included |
| --- | --- |
| Home | Live 3D hero with colourway switcher and callouts (still image first, live view on capable devices), best sellers, One turn (the Okuri TT-1 turns once round as you scroll, stopping at five parts with figures from its spec sheet, with a ruler, keyboard stops, finishes and Add to cart in view), featured collections drawn as line-up sheets whose products turn a quarter when pointed at, Anatomy (the Calder Drift comes apart on scroll as a numbered parts drawing with a parts list), category index |
| Shop | Shop, category and collection listings with filter chips, sorting, pagination and product cards with swatches and quick actions |
| Search | Header search overlay with suggestions, and a search page with a start sheet |
| Product page | Gallery of rendered stills, live 3D viewer that turns all the way round (view chips, "Turn once", a parts list that turns to any part, an angle ruler, explode, colour switch, keyboard controls), the Anatomy section on over-ear headphones, buying column with variants and stock, specifications, measurements, reviews and related products |
| Cart and checkout | Cart drawer and cart page with coupons; single-page checkout with live shipping and tax quotes; demo or Stripe payment; confirmation page with the tracking view |
| Account | Sign in, sign up, password reset; overview, order history and order detail with cancellation, address book, profile, password and signed-in devices |
| Help and content | Order tracking, contact form, questions and answers, store policies, the studio (about) page, sitemap and robots rules |
| Admin | Dashboard (sales against the previous period, daily revenue, best sellers, work waiting, recent orders); orders with search, filters and every step from packing to delivery, plus cancellations, refunds, returns and internal notes; products with variants, prices, stock and publishing, a 3D family and shape that can change after creation, and pictures rendered and saved from the product's sheet; categories; coupons; customers with sign-out from every device; review moderation with undo; the contact inbox; the newsletter list with CSV export |
| Staff and access | Users: every account, customers and staff, with search and filters by role, status and last sign-in; new accounts with a role and a password, generated and shown once or typed, which a staff member replaces at the first sign-in; role changes, disable and enable, password resets, sign-out from every device, and deletion. Roles: 42 permissions in 14 areas and seven presets (Owner, Admin, Manager, Catalog editor, Warehouse, Support, Viewer); new, duplicated and edited roles, set per area (None, View, Edit, Full) or permission by permission; a comparison of roles; and each role's members, who can be added and removed there. Audit log: every change to accounts, roles and passwords, refused attempts and exports, with filters. Each role sees only its sections and controls, and an admin page it may not open answers 404. Nobody can grant more than they hold, act on their own account from the admin or remove the last Owner, and changes that raise access ask for the actor's own password |
| Admin settings | The store's appearance: six templates (Measured sound, Dark studio, Bright gallery, Warm analog, Signal, Cyanotype); quick choices for light or dark, page tone, accent, type, corners and spacing; and every token under Advanced (colours, rules, type scale and sizes, weights, shape, spacing, motion, and the light and shadow of the live 3D stage). An unsaved look can be previewed on the store, seen only by the staff member who made it. A save is refused while a colour pair is below WCAG AA. The last 20 saves can be restored, and an appearance can be exported and imported as a JSON file. The admin itself keeps the shipped design, so a bad theme can never make the page that fixes it hard to read |
| Seasonal effects | Seven seasons: Tết Nguyên Đán and Tết Trung Thu on the lunar calendar (Vietnam, UTC+7), Christmas, New Year, Valentine's Day, Halloween and Black Friday. Each season runs every year from a set number of days before its holiday to a set number after, or is switched on or off by hand. It has an effect (blossom petals, paper lanterns, snow, confetti, hearts, bats or price tags) at three strengths, a ribbon with a link in the announcement bar, and an accent colour rebuilt to keep AA contrast. It also chooses its pages; checkout and the admin show it only when chosen. In Settings, Seasonal effects, the admin plans the year on a timeline, checks what shows on any date and previews a season on the store in that tab. Visitors can switch effects off |
| Design system | Tokens, typography, UI kit, motion primitives and drawing pieces, shown at `/dev/design` |

## Tech stack

| Layer | Tools |
| --- | --- |
| Framework | Next.js 16.5 (App Router, Cache Components, Partial Prefetching, Turbopack), React 19.3, TypeScript 5.9 in strict mode |
| Styling and motion | Tailwind CSS 4.3, GSAP 3.15, Motion 15, Lenis |
| 3D | three.js 0.187, React Three Fiber 9.8, drei 10.7 |
| Data | Prisma 7.10: SQLite through the libSQL adapter for local development, PostgreSQL through the pg adapter for hosting ([docs/DATABASES.md](docs/DATABASES.md)) |
| Validation and state | Zod 4, Zustand 5 |
| Payments and email | Stripe or a demo provider; console or Resend email |
| Testing | Vitest 5, Playwright 1.65 |

## Getting started

**Requirements:** Node.js 22.12 or newer and npm. The end-to-end tests and the image render script also need Google Chrome installed.

```bash
git clone https://github.com/Nhat12072002/storefront-3d.git
cd storefront-3d

cp .env.example .env    # then replace AUTH_SECRET with a long random string
npm install             # also generates the Prisma client
npm run db:setup        # applies migrations and seeds the demo store
npm run dev
```

Open <http://localhost:3000>.

The store runs on a local SQLite file by default. To run it on PostgreSQL (Neon, Supabase, Amazon RDS or your own server), set `DATABASE_URL` to a `postgresql://` URL and follow [docs/DATABASES.md](docs/DATABASES.md).

### Routes to try

| Route | What it shows |
| --- | --- |
| `/` | Home page with the live 3D hero |
| `/shop`, `/shop/headphones`, `/collections/studio-reference` | Listings with filters and sorting |
| `/products/sotto-one` | Product page; open the 3D thumbnail for the live viewer |
| `/search?q=walnut` | Search results |
| `/cart`, `/checkout` | Cart and checkout (add a product first) |
| `/account/sign-in`, `/account` | Sign in, then the account overview, orders, addresses and settings |
| `/track-order` | Order tracking by order number and email |
| `/about`, `/faq`, `/contact`, `/policies/shipping` | Studio, help and policy pages |
| `/admin` | The admin; sign in first with the seeded Owner, or with a preset's test account to see what that role sees |
| `/admin/settings/appearance` | The store's appearance: templates, tokens, preview on the store and history |
| `/admin/settings/seasons` | Seasonal effects: the year's timeline, each season's effect, ribbon, accent and pages, and a preview on the store |
| `/admin/users` | Every account, customers and staff: create, change a role, disable, reset a password, sign out, delete |
| `/admin/roles` | Roles and their permissions, Basic (a level per area) or Detailed (each permission), and each role's members |
| `/admin/audit` | The audit log of access changes, refusals and exports |
| `/dev/design` | Design system playground |
| `/dev/three/calibration` | Studio lighting and material calibration (development only) |
| `/api/health`, `/api/search/suggest?q=one` | Health check and search suggestions as JSON |

### Demo data

- **Accounts:** `npm run db:seed` creates the Owner and one customer account from the `SEED_ADMIN_*` and `SEED_CUSTOMER_*` values in `.env`. With `SEED_STAFF_PASSWORD` set, as in `.env.example`, it also creates one test account per preset role: `staff-admin@`, `manager@`, `catalog@`, `warehouse@`, `support@` and `viewer@` at the Owner's domain, all with that one password, which is for a local database. Change all of them before you deploy anywhere: on a database that is not local the seed refuses the demo passwords, and `npm run db:seed:staff -- --remote` needs a different `SEED_STAFF_<ROLE>_PASSWORD` for each role. You can also create your own account at `/account/sign-up`.
- **Coupons:** `WELCOME10`, `WINTER20`, `FIFTYOFF` and `FREESHIP` are valid. `EXPIRED15` and `MAXEDOUT` exist to show the error states.
- **Payments:** with empty Stripe keys, checkout uses a clearly labelled demo flow and no money moves. With Stripe test keys (`sk_test_…`), checkout redirects to Stripe Checkout. To receive webhooks locally, run `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.
- **Email:** with `EMAIL_PROVIDER=console`, password reset links and order emails are printed to the server log.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server; clears the development cache first when it was built on another branch |
| `npm run dev:fresh` | Clear the development cache, then start the development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript type check |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright, against a running server) |
| `npm run db:setup` | Apply migrations and seed the database |
| `npm run db:reset` | Drop, migrate and reseed the database |
| `npm run db:generate` | Generate the Prisma client for the database `DATABASE_URL` names (run it after switching between SQLite and PostgreSQL) |
| `npm run db:schema:postgres` | Write the PostgreSQL schema from `prisma/schema.prisma` (after a schema change) |
| `npm run db:seed:staff` | Add the staff test accounts and any missing preset role to a database that is kept, without the seed's wipe (`-- --remote` for a database on another machine) |
| `npm run db:grant-owner` | Break-glass: make an account an Owner and enable it, with `-- --email <address>` (`--reset-password` asks for a new password at a hidden prompt) |
| `npm run db:studio` | Browse the data in Prisma Studio |
| `npm run assets:render` | Render product images from the 3D models (needs `npm run dev`) |

## Environment variables

Copy `.env.example` to `.env`. Never commit `.env`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | The database, chosen by the URL scheme: `file:./prisma/dev.db` (SQLite, the default) or `postgresql://…` (see [docs/DATABASES.md](docs/DATABASES.md)) |
| `DIRECT_DATABASE_URL` | PostgreSQL only, optional: an unpooled URL for migrations when `DATABASE_URL` goes through a connection pooler |
| `DATABASE_AUTH_TOKEN` | Hosted libSQL (Turso) only; untested |
| `NEXT_PUBLIC_SITE_URL` | Public URL for canonical links, the sitemap, Open Graph and Stripe redirects |
| `AUTH_SECRET` | Secret that signs sessions and short-lived tokens |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | The Owner account created by the seed |
| `SEED_CUSTOMER_EMAIL`, `SEED_CUSTOMER_PASSWORD` | Customer account created by the seed |
| `SEED_STAFF_PASSWORD` | Optional, for a local database: one password for the test account of every preset role, created by the seed and `npm run db:seed:staff`. With `--remote`, set a different `SEED_STAFF_<ROLE>_PASSWORD` for each role instead |
| `SEED_STAFF_<ROLE>_EMAIL`, `SEED_STAFF_<ROLE>_PASSWORD` | Optional, per preset (`ADMIN`, `MANAGER`, `CATALOG`, `WAREHOUSE`, `SUPPORT`, `VIEWER`): another address, or a password of its own |
| `SEED_FORCE`, `SEED_WIPE_STAFF` | Leave unset. `1` lets the seed, which empties the database, run on one that is not local: see [docs/DATABASES.md](docs/DATABASES.md) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe test keys; leave empty for the demo payment flow |
| `EMAIL_PROVIDER` | `console` prints emails to the server log; `resend` sends them |
| `RESEND_API_KEY`, `EMAIL_FROM` | Resend settings, used only when `EMAIL_PROVIDER=resend` |
| `RATE_LIMIT_STORE` | `database` (default) keeps rate-limit counts in the database, shared by every instance and kept across restarts; `memory` keeps them in one server process |
| `TRUSTED_PROXY_HOPS` | How many reverse proxies stand in front of the store (default `0`); per-address limits read `X-Forwarded-For` from the right, past the entries those proxies wrote |
| `CLIENT_IP_HEADER` | Optional: a header your proxy overwrites with the client address on every request, such as `cf-connecting-ip`; read before `X-Forwarded-For` |

## 3D: live views and product imagery

![Catalogue line-up: all 26 products, each rendered from its procedural three.js model](docs/screenshots/catalogue.webp)

There are no photographs and no downloaded 3D files in this store. Every product is built in code from a typed descriptor, and the same model serves three purposes:

1. **Catalogue images.** `npm run assets:render` opens a development-only render route (`/render/product`) in headless Chrome for each product, colourway and view. It saves transparent WebP cut-outs (hero, angle, side and detail) and JPEG Open Graph cards: 210 images for 26 products. A product added in the admin gets the same set from its own sheet: the admin's browser draws each still with the store's scene, and the store keeps the files in the database and serves them from `/media/products/`, cached for a year under names that change with their content.
2. **The live product viewer.** On the product page, the 3D thumbnail opens a live view in the gallery stage. You can orbit, zoom, explode the parts and switch colourways, with the mouse, by touch or with the keyboard. three.js is downloaded only when the viewer opens, or on hover where the browser has hardware 3D.
3. **The live home hero.** The flagship headphones drift on the studio stage, turn toward the pointer and open their cups as the hero scrolls away. The framing, lens and light match the hero still, so the switch from the picture to 3D is not visible.
4. **One turn and Anatomy.** Two pinned home sections drive a live stage from the scroll: the Okuri TT-1 turns once round, and the Calder Drift comes apart along its cup axes while numbered dots follow each part. Both rest on rendered stills (`npm run assets:render -- --kind turn,anatomy`): with reduced motion or without scripts they show those stills, and without 3D the turn steps through them.

The live viewer turns all the way round and settles on the nearest 45°. Every live stage starts the same way: textures are painted in a worker, the model's geometry is built ahead in short steps, every shader is compiled behind the still, and only one stage boots at a time, so the page keeps answering while a view starts.

| Piece | Where | What it does |
| --- | --- | --- |
| Descriptor | `src/lib/three/model-descriptor.ts` | Zod schema of each family's parameters (shape, size, colours, parts) stored with the product |
| Models | `src/components/three/models/` | Nine families: over-ear, earbuds, bookshelf speaker, soundbar, portable speaker, turntable, amplifier, headphone stand and carry case |
| Geometry and materials | `src/components/three/geometry/`, `materials/` | Shared lofts, wells, knobs and grain UVs; physically based materials with seamless procedural textures |
| Studio stage | `src/components/three/stage/` | Key, fill and rim lights, a two-layer contact shadow that fades out before the edge of its plane, and camera framing that keeps the whole product and its shadow in view |
| Canvas toolkit | `src/components/three/canvas/` | At most two live WebGL canvases at a time, a visible one taking the slot of one off screen; each one pauses off screen, caps its pixel ratio per device class, compiles its shaders before the first frame and draws nothing while still |
| Showcase stages | `src/components/three/turn/`, `anatomy/`, `src/components/home/turn/`, `home/anatomy/` | One turn and Anatomy: scroll-driven storyboards, part markers and the stills they hand over to |
| Pictures | `src/lib/product-pictures.ts`, `src/components/three/render/` | One plan of the stills a product needs (colourways, views and the social card), shared by the render script and the admin, whose still renderer draws them in an off-screen canvas |

Live 3D is an enhancement: the server-rendered still is always the first paint and the largest contentful paint. A device without WebGL, with reduced motion or Save-Data turned on, or with a lost WebGL context keeps the still and the store works as before.

## Accessibility and performance

**Accessibility**

- A skip link and exactly one `<main>` landmark per page, even while Next.js keeps a page you left mounted in a hidden `<Activity>`.
- Native elements first: `<details>` accordions, `<dialog>` modals and drawers, and forms that post to Server Actions, so they work before the page hydrates.
- Forms keep what you typed after a refused submit, put each message under its field and move focus to the first field to fix. That field scrolls into view with its label visible.
- Visible focus on every control and touch targets of at least 44 px.
- `prefers-reduced-motion` turns off smooth scrolling, reveals, page transitions and live 3D. An appearance can also reduce motion for every visitor.
- Colours set in the admin keep WCAG AA contrast: the appearance editor lists every pair below it and refuses to save until they are fixed.
- Seasonal effects draw on a canvas hidden from assistive technology that never takes a pointer. Visitors can switch them off with a toggle in the announcement bar, and the device remembers it. With reduced motion, falling and rising effects do not draw; lanterns hang still.

**Performance**

- Cache Components and Partial Prefetching: each page sends a static shell at once and streams its personal parts (session, cart, wishlist) inside `<Suspense>`.
- Catalogue reads are cached and tagged. A change to an order, a review or a product expires only the tags that read it.
- The store's appearance is one cached read, written as CSS custom properties in the root layout. The store serves its own fonts, and a family the appearance does not use is never downloaded.
- The season of the day is a cached read too, so its ribbon and accent are part of each page's static shell. The effect's drawing code loads only when a season with an effect shows, after the page has loaded and gone idle. Its canvas caps the pixel ratio, scales the number of shapes to the window and pauses in a hidden tab.
- Product images are rendered ahead of time by the render script and served through `next/image`. Three.js, React Three Fiber and the models load only when a live view needs them.
- The live views follow the canvas rules in the 3D section: a budget of two live canvases, a paused frame loop off screen and shaders compiled before the first frame. Textures are painted in a worker and geometry is built in short steps, so in lab runs on a desktop the page was blocked for 0 to 11 ms in total while a stage started (on a CPU slowed four times, up to about 750 ms for the hero; see Known issues).
- Until a mono font arrives, its text is drawn in a fallback of the same width and height, so labels and figures do not rewrap and the page does not move when it swaps in.

## Project structure

```text
src/
├── app/           Routes: (store), (checkout), (admin), api, render, dev; sitemap and robots
├── actions/       Server Actions: auth, account, cart, checkout, orders, wishlist, contact, admin…
├── components/
│   ├── ui/        Design-system primitives and drawing pieces
│   ├── motion/    Reveal, split text, parallax, page transitions
│   ├── three/     Canvas toolkit, stage, materials, geometry, models, viewer, hero, render scene
│   ├── layout/    Header, mega menu, search overlay, cart drawer, mobile menu, footer
│   ├── admin/     Admin kit (tables, filters, forms, dialogs), shell and the admin pages' sections
│   └── …          Home, shop, product, cart, checkout, orders, account, support and content sections
├── config/        Store settings, routes, navigation, regions, tax
├── content/       Copy and facts for the help, policy and studio pages
├── domain/        Pure business rules: pricing, tax, shipping, coupons, orders, staff permissions and roles, appearance tokens, seasons and the lunar calendar
├── lib/           Database, auth, payments, email, validation, money
├── server/        Data access and services: catalogue, cart, checkout, orders, account, admin
└── stores/        Client state (Zustand)
prisma/            Schema, migrations, seed script and seed data; postgres/ holds the PostgreSQL schema and migrations
scripts/           Render pipeline, the PostgreSQL schema generator, the staff account scripts and development helpers
tests/             Unit, integration and end-to-end tests
docs/              Conventions, Next.js 16 notes, the database guide, the catalogue plan and screenshots
```

Further reading:

- [CHANGELOG.md](CHANGELOG.md): what changed in each release
- [docs/CONVENTIONS.md](docs/CONVENTIONS.md): code conventions, file ownership and the staff access checks
- [docs/NEXT16-NOTES.md](docs/NEXT16-NOTES.md): Next.js 16 rules this codebase follows (Cache Components, `proxy.ts`, caching)
- [docs/DATABASES.md](docs/DATABASES.md): running on SQLite or PostgreSQL, tests on each, migrations and how concurrent writes stay correct, staff accounts from the command line, the audit trail, and the upgrade to 0.4.0
- [docs/CATALOG-PLAN.md](docs/CATALOG-PLAN.md): products, colourways, coupons and shipping scenarios

## Branches, commits and releases

The repository follows Git Flow:

| Branch | Role |
| --- | --- |
| `main` | Released versions only; every merge is tagged (`v0.1.0`, `v0.2.0`, `v0.3.0`, `v0.3.1`, `v0.3.2`, `v0.4.0`, `v0.5.0`) |
| `develop` | Integration branch; finished work arrives through merge commits |
| `feature/*`, `fix/*`, `docs/*`, `chore/*` | One branch per area of work, merged into `develop` and kept for history |
| `release/*` | Version bump and changelog, merged into `main` and back into `develop` |
| `hotfix/*` | Urgent fixes to a released version: branched from `main`, merged into `main` with a tag and back into `develop` |

The graph below is condensed: each branch is drawn as one dot labelled with its number of commits.

```mermaid
%%{init: { 'gitGraph': { 'mainBranchName': 'main', 'rotateCommitLabel': true } } }%%
gitGraph
  commit id: "create next app"
  branch develop
  checkout develop
  branch chore/project-setup
  commit id: "setup · 3"
  checkout develop
  merge chore/project-setup
  branch docs/engineering-guides
  commit id: "guides · 2"
  checkout develop
  merge docs/engineering-guides
  branch feature/database-schema
  commit id: "schema · 2"
  checkout develop
  merge feature/database-schema
  branch feature/core-domain
  commit id: "domain · 5"
  checkout develop
  merge feature/core-domain
  branch feature/platform-services
  commit id: "platform · 3"
  checkout develop
  merge feature/platform-services
  branch feature/seed-data
  commit id: "seed data · 5"
  checkout develop
  merge feature/seed-data
  branch feature/catalog-services
  commit id: "catalogue · 5"
  checkout develop
  merge feature/catalog-services
  branch feature/commerce-backend
  commit id: "commerce · 5"
  checkout develop
  merge feature/commerce-backend
  branch feature/design-system
  commit id: "design system · 6"
  checkout develop
  merge feature/design-system
  branch feature/3d-product-pipeline
  commit id: "3D pipeline · 6"
  checkout develop
  merge feature/3d-product-pipeline
  branch docs/readme
  commit id: "readme · 1"
  checkout develop
  merge docs/readme
  checkout main
  merge develop tag: "v0.1.0"
  checkout develop
  branch feature/storefront-ui
  commit id: "storefront · 61"
  branch feature/3d-product-families
  commit id: "3D families · 17"
  checkout develop
  merge feature/storefront-ui
  merge feature/3d-product-families
  branch fix/storefront-polish
  commit id: "polish · 7"
  checkout develop
  branch feature/admin-dashboard
  commit id: "admin · 31"
  checkout develop
  merge fix/storefront-polish
  checkout feature/admin-dashboard
  merge develop
  checkout develop
  merge feature/admin-dashboard
  branch docs/readme-0.2.0
  commit id: "readme 0.2.0 · 2"
  checkout develop
  merge docs/readme-0.2.0
  branch release/0.2.0
  commit id: "release · 2"
  checkout main
  merge release/0.2.0 tag: "v0.2.0"
  checkout develop
  merge release/0.2.0
  branch fix/admin-not-found-status
  commit id: "not found · 1"
  checkout develop
  branch fix/stripe-refund-webhook
  commit id: "stripe refunds · 1"
  checkout develop
  branch fix/dev-cache
  commit id: "dev cache · 1"
  checkout develop
  branch feature/shared-rate-limits
  commit id: "rate limits · 4"
  checkout develop
  branch feature/admin-product-pictures
  commit id: "pictures · 9"
  checkout develop
  merge fix/admin-not-found-status
  merge fix/stripe-refund-webhook
  merge fix/dev-cache
  branch feature/postgresql
  commit id: "postgresql · 19"
  checkout develop
  branch feature/admin-appearance
  commit id: "appearance · 13"
  branch feature/seasonal-effects
  commit id: "seasons · 10"
  checkout develop
  merge feature/shared-rate-limits
  checkout feature/postgresql
  merge develop
  checkout develop
  merge feature/admin-product-pictures
  checkout feature/postgresql
  merge develop
  checkout develop
  merge feature/postgresql
  branch fix/race-leftovers
  commit id: "race fixes · 3"
  checkout develop
  merge fix/race-leftovers
  branch fix/category-tree-race
  commit id: "category race · 1"
  checkout develop
  merge fix/category-tree-race
  branch docs/readme-0.3.0
  commit id: "readme 0.3.0 · 6"
  checkout develop
  merge feature/admin-appearance
  checkout docs/readme-0.3.0
  merge develop
  checkout develop
  merge feature/seasonal-effects
  checkout docs/readme-0.3.0
  merge develop
  checkout develop
  merge docs/readme-0.3.0
  branch release/0.3.0
  commit id: "release 0.3.0 · 2"
  checkout main
  merge release/0.3.0 tag: "v0.3.0"
  checkout develop
  merge release/0.3.0
  branch fix/dev-prisma-client
  commit id: "dev server fixes · 4"
  checkout develop
  merge fix/dev-prisma-client
  branch release/0.3.1
  commit id: "release 0.3.1 · 3"
  checkout main
  merge release/0.3.1 tag: "v0.3.1"
  checkout develop
  merge release/0.3.1
  checkout main
  branch hotfix/0.3.2
  commit id: "hotfix 0.3.2 · 8"
  checkout main
  merge hotfix/0.3.2 tag: "v0.3.2"
  checkout develop
  merge hotfix/0.3.2
  branch feature/admin-users-roles
  commit id: "staff access · 32"
  checkout develop
  branch feature/3d-showcase
  commit id: "3D showcase · 47"
  checkout develop
  merge feature/admin-users-roles
  branch release/0.4.0
  commit id: "release 0.4.0 · 3"
  checkout feature/3d-showcase
  merge develop
  checkout develop
  merge feature/3d-showcase
  checkout main
  merge release/0.4.0 tag: "v0.4.0"
  checkout develop
  merge release/0.4.0
  branch release/0.5.0
  commit id: "release 0.5.0 · 3"
  checkout main
  merge release/0.5.0 tag: "v0.5.0"
  checkout develop
  merge release/0.5.0
```

To see the full history locally:

```bash
git log --graph --oneline --decorate --all
git log --first-parent --oneline develop   # one line per merged branch
```

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(account): add the address book` or `fix(3d): fade contact shadows before the frame edge`. Each commit carries a body that explains what changed for the shopper or the developer, and why.

## Testing

```bash
npm run db:setup   # integration tests copy the seeded database to prisma/test.db
npm test           # unit and integration tests
npm run dev        # in another terminal, then:
npm run test:e2e   # end-to-end tests in Chrome, desktop and mobile
```

| Suite | Files | Tests | What it covers |
| --- | --- | --- | --- |
| Unit | 77 | 1,466 | Money, pricing, tax, shipping, coupons, inventory, catalogue rules and search text, the order state machine, rate limits, product pictures and share cards, appearance tokens and colour contrast, the lunar calendar and the seasons, and the PostgreSQL schema; for staff access, the permissions, presets, role levels and access rules, the admin's path rules, the staff migration's SQL, and static guards against authorizing on the legacy role or editing an audit row; for the live 3D stages, the canvas budget and handover, shader warm-up, geometry built in steps and shared between stages, the texture worker, the turn and anatomy storyboards, part anchors and markers, camera framing and the motion pause |
| Integration | 39 | 1,766 | Seed, catalogue, cart, wishlist, checkout, the Stripe webhook, orders and rate limits on a copy of the seeded database, and every admin area, appearance and seasons included: access, lists, writes, cache tags and races. Staff access: the permission matrix (every admin action, service and admin route against every kind of caller), users, roles, the audit log, disabled accounts and forced password changes, races between access changes, the staff migration on a 0.3.2 database, and the staff scripts |
| End to end | 16 | 80 | Browsing, search, cart, checkout and tracking, the account, wishlist, support pages, 3D, phones, the admin from sign-in to a delivered order, appearance templates and preview, and seasonal effects; for each preset role, its sections, the pages that answer it 404 and the controls it lacks; and an Owner who creates a staff account, widens its role and disables it; One turn, Anatomy and the live view on desktop and phones, with and without WebGL |

On SQLite, 3,222 of the 3,232 unit and integration tests pass and the other 10 are skipped: they run only on PostgreSQL. All 80 end-to-end tests pass. The whole suite also runs on PostgreSQL (with `TEST_DATABASE_URL`, as [docs/DATABASES.md](docs/DATABASES.md) describes), where 3,210 tests pass and the 22 that apply only to SQLite are skipped. The end-to-end run used a production build (`npm run build`, then `npm start`) with its own copy of the database, because the tests place orders and create accounts.

The admin tests sign in as the seeded Owner. They read `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from `.env` (or `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`) and are skipped when neither is set. The tests by role (`tests/e2e/access-roles.spec.ts`) also sign in with one test account per preset: `E2E_STAFF_<ROLE>_EMAIL` and `E2E_STAFF_<ROLE>_PASSWORD`, or else the address and password the seed gives that account (`SEED_STAFF_<ROLE>_EMAIL` or the default address, and `SEED_STAFF_<ROLE>_PASSWORD` or `SEED_STAFF_PASSWORD`). Seed the end-to-end database with those variables set, and run the tests with the same ones; a role without them is skipped, with a message that names what to set. Sign-in allows 8 attempts per address every 15 minutes, so each role signs in once per run and keeps its session in `tests/e2e/.auth/` (git-ignored).

## Known issues

- **Per-address limits trust the proxy setup you declare.** Set `TRUSTED_PROXY_HOPS` to the number of reverse proxies in front of the store. With no proxy (`0`), `next start` keeps an `X-Forwarded-For` header the client sent, so a client can choose the address its limits count against. Do not expose `next start` directly. Sign-in is also limited per email address, so a forged header alone does not lift that limit.
- **Hosted libSQL (Turso) is untested.** `DATABASE_URL` accepts a `libsql://` URL, but nothing has run against Turso yet, and its migrations must be applied by hand. SQLite files and PostgreSQL run every test suite.
- **Pictures rendered in the admin live in the database.** The store serves them itself, with a one-year cache. That suits a catalogue of this size; a large one would keep them in object storage behind a CDN.
- **Rendering pictures needs WebGL 2** in the admin's browser, and the tab has to stay open in front while it renders: browsers stop drawing in background tabs, and the render then stops with a message.
- **Back after signing out can still show a first name and a cart.** Pages that hold an account (the account, the admin, the cart, wishlist, contact form and checkout of a signed-in customer, and every order confirmation) are never stored by the browser, and a copy it keeps in its back/forward cache reloads. Other store pages the browser stored while someone was signed in can still show their first name in the header, their cart and their wishlist when Back reaches them after the sign-out.
- **Nobody is emailed about access changes.** The store sends no email when an account's role, status or password changes; the audit log is the record. Staff accounts start with a password handed over in person, not an emailed invitation. With the console mail provider a reset link only reaches the server log, so an Owner who is locked out uses `npm run db:grant-owner`.
- **The audit trail keeps personal data.** Its rows keep names, email addresses and IP addresses indefinitely. Erasing a person is a database procedure ([docs/DATABASES.md](docs/DATABASES.md), "The audit trail"), and someone with the database's credentials could drop the triggers that keep the rows unchanged.
- **Live 3D still blocks slow phones for a moment.** With the CPU slowed four times, starting a stage blocks the page for about 120 to 750 ms in total, most of it evaluating three.js itself and the first frames of the scene. A full-speed desktop stays within budget. Phones with reduced motion, Save-Data or no WebGL keep the stills.
- **Seasonal effects cost some main-thread time on slow phones.** In lab runs with the CPU slowed four times, a few taps answered later while an effect drew. The effect pauses for each tap and draws at most 30 frames a second. Visitors can switch it off, and a season can use the subtle strength or no effect at all. The effects were tested in Chrome only.

## Roadmap

1. **Continuous integration:** lint, type check, unit and integration tests on SQLite and PostgreSQL and a production build on every pull request, then the end-to-end suite against a preview deployment.
2. **Deployment:** a deployment guide (hosting, a managed PostgreSQL database, the proxy settings) and a public demo.
3. **Staff:** email invitations once a real mail provider replaces the console one, and two-step sign-in for staff.
4. **3D in the room:** export the procedural models as glTF and USDZ, so phones can place a product in the room with AR.
5. **Performance budgets:** Lighthouse checks in CI and real-user Core Web Vitals.

---

<sub>SOTTO and its brands are fictional. Products, customers, reviews and orders in the seed data are generated for demonstration only.</sub>
