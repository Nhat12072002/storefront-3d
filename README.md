<div align="center">

# SOTTO

**A premium audio storefront with real-time 3D product staging.**

Every product in the catalogue is modelled procedurally in three.js, and the same models render the shop's product photography.

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-R3F_9-000000?logo=threedotjs&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2d3748?logo=prisma&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-test_mode-635bff?logo=stripe&logoColor=white)
![Status](https://img.shields.io/badge/status-work_in_progress-d6a024)

</div>

![Product renders generated from the procedural 3D models](docs/screenshots/products.png)

> [!NOTE]
> **Work in progress.** The data layer, commerce backend, design system and 3D render pipeline are in place. The storefront pages are being built on the [`feature/storefront-ui`](../../tree/feature/storefront-ui) branch. SOTTO is a fictional brand: no real products are sold.

## Contents

- [Overview](#overview)
- [Project status](#project-status)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Environment variables](#environment-variables)
- [Product imagery pipeline](#product-imagery-pipeline)
- [Project structure](#project-structure)
- [Branches and commits](#branches-and-commits)
- [Testing](#testing)
- [Known issues](#known-issues)
- [Roadmap](#roadmap)

## Overview

SOTTO sells headphones, earbuds, speakers, hi-fi and accessories from five fictional houses: Sotto, Nordhavn, Okuri, Calder and Halde. The project is a full-stack store:

- **Catalogue** with categories, collections, faceted listings, search suggestions and verified reviews.
- **Commerce**: cart and wishlist for guests and signed-in customers, coupons, shipping methods, tax, checkout through Stripe (test mode) or a built-in demo payment flow, order tracking and cancellation, and transactional email.
- **3D**: a studio stage with physically based materials, procedural product models driven by a typed descriptor, and a headless render route that produces the catalogue imagery.

**Design direction, "Measured sound":** warm stone surfaces (`#dfdedb`), ink type (`#26251e`) and a single blueprint-blue accent (`#2456d6`), set in Reddit Sans and Reddit Mono. Technical-drawing details, such as dimension lines and annotations, carry the product story.

## Project status

| Area | Status |
| --- | --- |
| Database schema, migrations and seed data (26 products, 62 customers, 332 orders) | ✅ Done |
| Domain rules: money, pricing, tax, shipping, coupons, inventory, order state machine | ✅ Done, unit tested |
| Catalogue services: listings, facets, search, reviews, newsletter, contact | ✅ Done |
| Commerce backend: cart, wishlist, checkout, payments, orders, email | ✅ Done, integration tested |
| Design system: tokens, UI primitives, motion, smooth scroll | ✅ Done, see `/dev/design` |
| 3D pipeline: stage, materials, models, render script | 🟡 Headphones and earbuds finished; speakers, hi-fi and accessories still use placeholder geometry |
| Storefront pages: home, shop, product, cart, checkout, account | 🚧 In progress on `feature/storefront-ui` |

## Screenshots

| Design system playground | 3D material calibration |
| :---: | :---: |
| ![Design system playground at /dev/design](docs/screenshots/design-system.png) | ![Studio and material calibration scene at /dev/three/calibration](docs/screenshots/materials.png) |
| `/dev/design` | `/dev/three/calibration` |

## Tech stack

| Layer | Tools |
| --- | --- |
| Framework | Next.js 16.5 (App Router, Cache Components, Turbopack), React 19.3, TypeScript 5.9 in strict mode |
| Styling and motion | Tailwind CSS 4.3, GSAP 3.15, Motion 15, Lenis |
| 3D | three.js 0.187, React Three Fiber 9.8, drei 10.7 |
| Data | Prisma 7.10 with the libSQL adapter, SQLite for local development |
| Validation and state | Zod 4, Zustand 5 |
| Payments and email | Stripe or a demo provider; console or Resend email |
| Testing | Vitest 5, Playwright |

## Getting started

**Requirements:** Node.js 22.12 or newer and npm. The image render script also needs Google Chrome installed.

```bash
git clone https://github.com/Nhat12072002/storefront-3d.git
cd storefront-3d

cp .env.example .env    # then replace AUTH_SECRET with a long random string
npm install             # also generates the Prisma client
npm run db:setup        # applies migrations and seeds the demo store
npm run dev
```

Open <http://localhost:3000>.

### Routes to try

| Route | What it shows |
| --- | --- |
| `/` | Storefront home: a placeholder on `main`, the page in progress on `feature/storefront-ui` |
| `/dev/design` | Design system playground: colour, type, components and motion |
| `/dev/three/calibration` | Studio lighting and material calibration (development only) |
| `/render/product?input=…` | Headless product render used by the image pipeline (development only) |
| `/api/health` | Health check, including the product count |
| `/api/search/suggest?q=one` | Search suggestions as JSON |

### Demo data

- **Accounts:** `npm run db:seed` creates one admin and one customer account from the `SEED_ADMIN_*` and `SEED_CUSTOMER_*` values in `.env`. Change them before you deploy anywhere.
- **Coupons:** `WELCOME10`, `WINTER20`, `FIFTYOFF` and `FREESHIP` are valid. `EXPIRED15` and `MAXEDOUT` exist to show the error states.
- **Payments:** with empty Stripe keys, checkout uses a clearly labelled demo flow and no money moves. With Stripe test keys (`sk_test_…`), checkout redirects to Stripe Checkout. To receive webhooks locally, run `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript type check |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright) |
| `npm run db:setup` | Apply migrations and seed the database |
| `npm run db:reset` | Drop, migrate and reseed the database |
| `npm run db:studio` | Browse the data in Prisma Studio |
| `npm run assets:render` | Render product images from the 3D models (needs `npm run dev`) |

## Environment variables

Copy `.env.example` to `.env`. Never commit `.env`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLite file, `file:./prisma/dev.db` by default |
| `NEXT_PUBLIC_SITE_URL` | Public URL for canonical links, Open Graph and Stripe redirects |
| `AUTH_SECRET` | Secret that signs sessions and short-lived tokens |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Admin account created by the seed |
| `SEED_CUSTOMER_EMAIL`, `SEED_CUSTOMER_PASSWORD` | Customer account created by the seed |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe test keys; leave empty for the demo payment flow |
| `EMAIL_PROVIDER` | `console` prints emails to the server log; `resend` sends them |
| `RESEND_API_KEY`, `EMAIL_FROM` | Resend settings, used only when `EMAIL_PROVIDER=resend` |

## Product imagery pipeline

Each product has a typed model descriptor: its family, dimensions and colourways. The same seed data feeds the database and the renderer, so every image matches its product.

`npm run assets:render` opens `/render/product` in Chrome through Playwright, once per product, colour and view, and writes:

- `public/images/products/<slug>/<colour>-<view>.webp`: 1600 × 1600 cut-outs with transparency, in four views (hero, angle, side and detail)
- `public/images/og/<slug>.jpg`: 1200 × 630 Open Graph cards

By default it skips families whose model is still a placeholder. Use `--all-families` to render them as well, or `--only <slug>` to render a single product.

## Project structure

```text
src/
├── app/           Routes: (store), (checkout), api, render, dev
├── actions/       Server Actions: cart, checkout, orders, wishlist, reviews, newsletter…
├── components/
│   ├── ui/        Design-system primitives
│   ├── motion/    Reveal, split text, parallax, page transitions
│   ├── three/     Stage, materials, geometry, procedural models, render scene
│   └── …          Storefront sections (in progress)
├── config/        Store settings, routes, regions, tax
├── domain/        Pure business rules: pricing, tax, shipping, coupons, orders
├── lib/           Database, auth, payments, email, validation, money
├── server/        Data access and services: catalogue, cart, checkout, orders
└── stores/        Client state (Zustand)
prisma/            Schema, migrations, seed script and seed data
scripts/           Render pipeline and development helpers
tests/             Unit and integration tests
docs/              Conventions, Next.js 16 notes and the catalogue plan
```

Further reading:

- [docs/CONVENTIONS.md](docs/CONVENTIONS.md): code conventions and file ownership
- [docs/NEXT16-NOTES.md](docs/NEXT16-NOTES.md): Next.js 16 rules this codebase follows (Cache Components, `proxy.ts`, caching)
- [docs/CATALOG-PLAN.md](docs/CATALOG-PLAN.md): products, colourways, coupons and shipping scenarios

## Branches and commits

The repository follows a Git Flow layout:

| Branch | Role |
| --- | --- |
| `main` | Stable foundation; receives `develop` when a milestone is reached |
| `develop` | Integration branch; finished work arrives through merge commits |
| `chore/*`, `docs/*`, `feature/*` | One branch per area of work, kept after merging for history |
| `feature/storefront-ui` | Storefront pages in progress, not merged yet |

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(cart): …`, `test(domain): …` or `docs: …`.

## Testing

```bash
npm run db:setup   # integration tests copy the seeded database to prisma/test.db
npm test
```

The suite has 467 tests: unit tests for the domain rules, and integration tests for the seed, catalogue, cart, wishlist, checkout, Stripe webhook and order services. At the moment 464 pass. The 3 failures are listed under [Known issues](#known-issues).

## Known issues

- 3 catalogue integration tests fail: the new-arrival and listing rails return products outside the expected set.
- `npm run lint` reports 3 errors: one in the checkout form (in progress) and two in the 3D calibration scene.
- Speakers, hi-fi and accessories still use placeholder geometry, so only headphones and earbuds have rendered images.
- The storefront pages are not finished. On `main`, `/` shows a placeholder.

## Roadmap

1. Store layout: announcement bar, header with mega menu, footer
2. Home page with a 3D hero and editorial sections
3. Shop listings, and a product page with a live 3D viewer
4. Cart drawer, checkout and account pages
5. Remaining 3D product families
6. Design, accessibility and performance audit, then a verified production build

---

<sub>SOTTO and its brands are fictional. Products, customers, reviews and orders in the seed data are generated for demonstration only.</sub>
