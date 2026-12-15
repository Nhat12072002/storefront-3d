# Engineering conventions

SOTTO is a premium audio storefront: Next.js 16.5 (App Router, Cache Components), React 19,
TypeScript, Tailwind v4, React Three Fiber, Prisma 7 on SQLite. This file is the rulebook for
everyone (people and coding agents) working in this repository. Read it fully before writing code.

Companion documents — read the ones your task touches:

| File | What it fixes |
| --- | --- |
| `docs/NEXT16-NOTES.md` | Next.js 16.5 rules. **This is not the Next.js you remember** — read it before any route, action or data code. |
| `docs/CATALOG-PLAN.md` | Brands, categories, products, colour keys, coupons (binding identifiers). |
| `src/app/globals.css` | Design tokens: colour, type, spacing, radii, motion (`@theme`). |
| `README.md`, "3D: live views and product imagery" | 3D architecture, procedural models, where GLB files go. |
| `prisma/schema.prisma` | Data model. |
| `src/types/*.ts` | DTO contracts between services and UI. |

## 1. Commands

```bash
npm run typecheck          # tsc --noEmit (whole project)
npm run lint               # eslint (pass paths to lint only your files: npx eslint src/server/cart)
npm run test               # vitest (unit + integration)
npm run db:migrate         # create/apply a migration after editing schema.prisma
npm run db:seed            # reseed the local database
node scripts/dev/shot.mjs <route> <out.png> [--mobile] [--full] ...   # screenshot + console diagnostics
```

**One Next.js process per project.** A lockfile blocks a second `next dev`/`next build`. While several
agents work in parallel, a shared dev server is already running at `http://localhost:3000`:

- Never run `next dev`, `next build`, `next start`, `npm run dev|build|start`.
- Never kill Node/Chrome processes you did not start. Never delete `.next/`.
- Do not edit `package.json`, `next.config.ts`, `tsconfig.json`, `prisma/schema.prisma`, `eslint.config.mjs`
  or files under `docs/` you were not assigned. Need a dependency or a schema change? Stop and say so in your report.
- `npm install` is forbidden during parallel work (it rewrites the lockfile under other agents).
- Keep heavy commands rare: run `npm run typecheck` when a chunk of work is complete, not after every file.
  Other agents' unfinished files may show errors — fix only errors in files you own and list the rest in your report.

## 2. Project layout and ownership

```
src/
  app/                    Routes. Pages compose components and call services; no business logic here.
    (store)/              Storefront pages (share the header/footer shell)
    admin/                Admin dashboard (own layout)
    api/                  Route Handlers (search suggestions, uploads, webhooks, health)
  components/
    ui/                   Design-system primitives (Button, Input, Dialog, …). No data fetching.
    motion/               Motion primitives (reveal, split text, …)
    commerce/             Shared commerce pieces (ProductCard, Price, RatingStars, QuantityStepper, …)
    layout/               Announcement bar, header, mega menu, search overlay, cart drawer, footer
    home/ shop/ product/ cart/ checkout/ account/ admin/ content/   Page-specific components
    three/                Everything React Three Fiber (never imported by Server Components directly)
  server/                 Server-only services: database access + business orchestration
  domain/                 Pure functions, no I/O (pricing, coupon rules, order state machine). Unit-tested.
  actions/                Server Actions ("use server"): authorize → validate → call a service → expire cache → return
  lib/                    Cross-cutting: db, auth, validation, money, payments, email, seo, three descriptors
  stores/                 Zustand client stores (cart mirror, wishlist mirror, overlays, history)
  hooks/                  Shared client hooks
  config/                 Static configuration (store facts, routes, navigation, editorial images, tax)
  types/                  DTO contracts
  generated/prisma/       Prisma Client (generated; never edit; gitignored)
prisma/                   schema, migrations, seed
scripts/                  Tooling (image renderer, decoder copy, dev helpers)
tests/                    unit/, integration/, e2e/
public/                   images/ (rendered), models/ (GLB drop-in), textures/, uploads/ (runtime)
```

Ownership rule for parallel work: **edit only the files and folders named in your brief.** If you need a
change in someone else's file, do not make it — describe it in your report. Shared contract files
(`src/types/*`, `src/config/store.ts`, `src/config/routes.ts`, `src/lib/money.ts`, `src/lib/utils.ts`,
`src/lib/cookies.ts`, `src/lib/product-images.ts`, `src/lib/three/model-descriptor.ts`,
`src/lib/validation/address.ts`, `src/server/cache-tags.ts`, `src/stores/*`) may be **extended**
(new optional fields, new exports) by the owner of the relevant domain, never renamed or reshaped.

## 3. Layering and data flow

```
Server Component (page) ──reads──▶ src/server/* (cached reads return DTOs)
Client Component ──calls──▶ src/actions/* ──▶ src/server/* ──▶ db
                                    │
                                    └─ returns ActionResult<T>; client updates Zustand mirror / form state
```

- Only `src/server/**`, `src/lib/db.ts`, `src/lib/auth/**`, `prisma/**` and `scripts/**` import the Prisma client.
  Every such module starts with `import "server-only";` (except seed/scripts).
- Services return **DTOs** from `src/types` — plain objects, ISO-8601 date strings, integer cents.
  Prisma model types never cross into components. `Json` columns are parsed with zod on the way out.
- Money is integer cents everywhere (`Money` type). Format only at the edge with `formatMoney()`.
- Build internal links with `routes.*` from `src/config/routes.ts`. No hand-typed URLs.
- Store facts (name, policies, countries) come from `src/config/store.ts`. Never restate them as literals.
- Business rules live in `src/domain/**` as pure functions with unit tests; services orchestrate them.
- No magic numbers or strings: name them as constants. No `any`; no non-null `!` on values that can be null.
- Prefer early returns, functions under ~40 lines, files under ~250 lines, at most 3 positional parameters
  (use an options object beyond that). Names in English: `camelCase` values, `PascalCase` types/components,
  `SCREAMING_SNAKE_CASE` constants, booleans prefixed `is/has/can/should`.
- Comments explain **why**, not what. Do not swallow errors: handle them or log with context and rethrow.

## 4. Next.js 16.5 patterns used in this app

`docs/NEXT16-NOTES.md` is authoritative. The patterns we standardise on:

**Cached catalog reads.** Public data that is the same for every visitor is read through
`'use cache'` functions in `src/server/catalog/**` with an explicit `cacheLife` and tags from
`src/server/cache-tags.ts`:

```ts
import "server-only";
import { cacheLife, cacheTag } from "next/cache";

export async function getProductBySlug(slug: string): Promise<ProductDetailDTO | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products, CacheTags.product(slug));
  const row = await db.product.findFirst({ where: { slug, status: "ACTIVE" }, include: productDetailInclude });
  return row ? toProductDetailDTO(row) : null;
}
```

**Per-visitor reads** (session, cart, wishlist, orders, everything in admin) are request-time data:
they read cookies and are never wrapped in `'use cache'`. The component that awaits them must sit
inside `<Suspense>` with a skeleton fallback so the page keeps a static shell.

**The frozen-read trap.** Our SQLite driver is synchronous, so Next.js does not notice an uncached
Prisma read: a route that only does `await db.x.findMany()` builds as static (`○`) with the data
frozen at build time, and no error is raised (`docs/NEXT16-NOTES.md` section 5). Every Prisma read is
therefore exactly one of: (a) shared data inside `'use cache'` with `cacheLife` + `cacheTag`, or
(b) request-time data that starts with `await io()` (from `next/cache`) or reads `cookies()` first, and
renders under `<Suspense>`. After a production build, read the route table: a page that shows live
data must print `◐` or `ƒ`, never `○`.

**Search params and params** are Promises. Do not `await` them at the top of a page or layout: pass the
promise to a child rendered inside `<Suspense>`, resolve there, then call cached services with plain values.

**Time and randomness.** `new Date()`, `Date.now()`, `Math.random()`, `crypto.randomUUID()` during a
prerender are build errors, even inside `<Suspense>`. In Server Components call them only after
`await io()` (inside `<Suspense>`) or inside a `'use cache'` function; in Server Actions and Route
Handlers they are fine. Client Components that read them during render need `use(io())`.
For "current year" style needs use a cached helper, not a top-level `new Date()`.

**Never export** `dynamic`, `revalidate`, `fetchCache`, `runtime`, `dynamicParams` from a route file.

**Invalidation.** After a mutation, expire exactly the tags that changed: `updateTag(tag)` in Server
Actions, `revalidateTag(tag, "max")` in Route Handlers. Stock, price, image, review or status changes of
a product expire `productTags(slug)`.

**Navigation state.** Routes stay mounted in `<Activity mode="hidden">` after navigation, so overlays
and form state survive. Close overlays on route change (`useUiStore.getState().closeAll()`), and reset
forms deliberately.

**Images.** `next/image` only. No `priority` prop (deprecated): use `preload` for the one LCP image.
Allowed `quality` values: 60, 75, 90. Always pass `sizes` with `fill`.
Product images are square transparent cut-outs (`src/lib/product-images.ts`): always put them on a
ground of the design system (stone, surface or blueprint; not ink, where dark products disappear).
Editorial pictures (`src/config/editorial-images.ts`) are opaque and carry their own ground: place
each one on a section of the same ground, or frame it deliberately.

## 5. Server Actions and forms

- Files in `src/actions/` start with `"use server";` and export only async functions named `*Action`.
- Every action: (1) check who is asking inside the action — actions are public POST endpoints. An admin
  action calls `authorize(requirement)` before it reads its input and returns a refusal through
  `refused()` or `refusedForm()` (`src/actions/admin/refused.ts`); a store or account action re-reads the
  session with `getCurrentUser()` (section 6), (2) parse input with a zod schema →
  `fail("VALIDATION", …, toFieldErrors(error))`, (3) call the service, (4) expire cache tags, (5) return
  `ActionResult<T>` (`ok(...)` / `fail(...)` from `src/types/action.ts`). Expected failures are returned,
  never thrown. `redirect()`/`notFound()` are called outside `try/catch`.
- Forms use `<form action={formAction}>` + `useActionState` with `FormState` from `src/types/action.ts`:
  echo `values` back so inputs keep their content, render each field error under its field
  (`aria-describedby`, `aria-invalid`), and show a confirmation only after the server confirmed it.
  Add native constraints (`required`, `type`, `minLength`, `autoComplete`) for instant feedback; the
  server is still the authority.
- Buttons that trigger work show a pending state (`useFormStatus` or the `pending` flag) and are
  protected against double submission.
- No fake functionality: every button, link and form performs a real action. If something cannot be
  real without credentials (payments, email), route it through the provider interface in `src/lib/*`
  and label the demo path honestly in the UI.

## 6. Authentication and authorization (contract)

`src/lib/auth` exports — use these, never read the session cookie yourself:

```ts
// The store and the account
getCurrentUser(): Promise<SessionUser | null>   // request-time; call inside <Suspense>; never redirects
requireUser(nextPath?: string): Promise<SessionUser>   // redirects to routes.signIn(nextPath) when signed out

// The admin (src/lib/auth/access.ts)
getCurrentStaff(): Promise<StaffSession | null>   // null: signed out, disabled or customer; never redirects
requireStaff(nextPath?): Promise<StaffSession>    // signed out → sign-in; customer → notFound();
                                                  // password change due → routes.accountPasswordRequired()
requirePermission(requirement, nextPath?): Promise<StaffSession>   // requireStaff, then notFound() without it
authorize(requirement): Promise<ActionResult<StaffSession>>   // actions, write services: signed out → sign-in;
                                                              // customer → notFound(); lacking it → FORBIDDEN
authorizeRequest(requirement): Promise<StaffSession | null>   // route handlers: null → a bare 404
isCurrentUserStaff(): Promise<boolean>            // the store header's Admin link
```

A requirement (`AccessRequirement` in `src/types/access.ts`) is a permission key such as
`"orders.view"`, `{ allOf: [...] }`, `{ anyOf: [...] }`, `"staff"` (any staff account) or `"owner"`.
`can(access, requirement)` (`src/domain/access/can.ts`, pure) is the check behind every helper, and the
one widgets use.

- Admin access comes from the account's staff role (`StaffMember` → `StaffRole`), never from
  `User.role`. A role is a set of the 42 permission keys of `src/domain/access/permissions.ts`; the
  seven presets are in `src/domain/access/presets.ts`, and the Owner role holds every key in code.
  `User.role` is kept only as a mirror of "active Owner", so a rollback to 0.3.2 fails closed.
- Protect `/account/**` and `/admin/**` in the **page or leaf component** (`await requireUser()` /
  `await requirePermission(...)`, or `requireStaff()` where any staff member may look), not only in a
  layout, and again inside every action, service and Route Handler:
  - Admin read services start with `beginRead(requirement)` (`src/server/admin/access/read-guard.ts`):
    `requirePermission`, then `await io()`.
  - Admin actions call `authorize` first, then parse. A refusal goes through `refused()` or
    `refusedForm()`, which re-render the page (`refresh()`), so the control the role has lost disappears.
  - Route handlers call `authorizeRequest` and answer null with their own bare 404.
  - Widgets on a page that other roles also open (dashboard panels, counts, buttons, links) check
    `can()`, or render under `<Can permission="...">` (`src/components/admin/shell/can.tsx`), and hide
    themselves. Never `requirePermission` there: its `notFound()` would replace the whole page.
- `src/proxy.ts` redirects a visitor without a session cookie to sign in. On `/admin/**` only it also
  makes one indexed session read (`readProxySession`) that carries the account's staff access, and
  applies the path rules of `src/components/admin/shell/admin-sections.ts`: each section's key, a few
  sub-path rules (`/admin/products/new` needs `products.create`, and so on), and Owners only for a path
  outside every rule. A dead session or a disabled account is sent to sign in; a customer, or staff
  whose role does not open the path, gets a real 404; staff whose password was set by someone else are
  sent to `routes.accountPasswordRequired()` to choose their own. The pages check inside `<Suspense>`,
  after the 200 has gone out. Nothing else touches the database there, and the proxy is never the
  protection. `/api/admin/**` is outside the matcher: its handlers check for themselves.
- Access writes (giving, changing or removing a role; disabling, enabling, resetting a password,
  signing out everywhere, deleting an account; creating, editing or deleting a role) run inside
  `withAccessChange` (`src/server/admin/access/lock.ts`). It serializes them, re-reads the actor inside
  the lock, checks the rules of `src/domain/access/rules.ts` before the first write, and writes the
  audit row in the same transaction. A write that can raise someone's access, set a password, enable or
  delete an account, or disable an Owner asks for the actor's own password first (`requiresStepUp`).
- Passwords: bcrypt hash, never logged, never returned. Sessions: random token in an httpOnly cookie,
  SHA-256 hash in the database. Cookie names and options live in `src/lib/cookies.ts`. The cookie holds
  nothing else: roles and permissions are read from the database, so taking access away is one write
  that the next request sees.
- Do not reveal whether an email is registered (sign-in errors, password reset). A disabled account gets
  the same sign-in error as a wrong password.

Rules for admin code (tests enforce 1, 2 and 5):

1. Every page and route handler under `/admin` has a row in `EXPECTED`
   (`tests/unit/access-admin-paths.test.ts`). A path outside every rule is for Owners only, and the test
   fails on a page that ends up there.
2. Every admin action calls `authorize` first. `tests/integration/admin-permission-matrix.test.ts` runs
   every exported admin action and service, and both admin route handlers, signed out, as a customer, as
   staff with every key but the one it needs, as staff with exactly that key, disabled, and with a
   password change due.
3. Permission-filtered data never goes into a shared `'use cache'` entry. Admin reads stay request-time.
4. `StaffAccess` never reaches a Client Component. Pass booleans, section keys or the role name.
5. Nothing authorizes on `User.role` (`tests/unit/access-guards.test.ts`, which also fails on code in
   `src/` that updates or deletes an audit row).

The static shell of an admin page holds only what every permitted viewer of the path sees: titles,
neutral leads, frames and unlabeled skeletons. Links and buttons that depend on a permission, counts,
names, role names, emails and panel numbers that depend on which panels show all render under
`<Suspense>`.

## 7. Services (who provides what)

| Module | Provides |
| --- | --- |
| `src/server/catalog` | products (detail, lists with filters/sort/pagination/facets), categories, brands, collections, related, search suggestions |
| `src/server/reviews` | product reviews, rating summary, submit review |
| `src/server/engagement` | newsletter subscription, contact messages |
| `src/server/cart` | cart read/mutations, coupon apply/remove, guest→user merge, quote (shipping + tax) |
| `src/server/wishlist` | wishlist read/toggle/remove/move-to-cart, guest→user merge |
| `src/server/checkout` | checkout context, place order (stock check + transaction), payment confirmation |
| `src/server/orders` | order history, order detail, tracking lookup, status transitions |
| `src/server/account` | profile, addresses, password change |
| `src/server/admin` | dashboard metrics, product/category/order/customer/coupon management; staff accounts, roles and the access audit trail (`access/`) |
| `src/lib/payments` | `PaymentProvider` interface, demo provider, Stripe provider |
| `src/lib/email` | `sendEmail()` with console and Resend providers |
| `src/lib/auth` | sessions, password hashing, the account and staff access checks (section 6) |
| `src/lib/rate-limit` | `rateLimit()` shared through the database (or memory), `getClientIp()` |

Cross-module calls go through each module's `index.ts`. Mutating services return `ActionResult<T>`.

## 8. UI rules (the tokens are in `src/app/globals.css`)

- Use the tokens and primitives of the design system. Do not invent colours, radii, shadows, font
  sizes or a second button style. No violet. No decorative gradients. No glass blur stacks.
- The product is the picture: big, on the page's own stone ground, a different view in every section.
  No caption under a picture. No placeholder boxes, no lorem ipsum, no emoji as icons (lucide-react only).
- Copy is plain and specific: headings name things, buttons are verb + object ("Add to cart"),
  one fact is worded one way everywhere. No slop words ("elevate", "seamless", "unleash", "immersive",
  "revolutionary", "crafted with passion"…), no exclamation marks, sentence case.
- Every async surface has loading, empty and error states. Every interactive element has hover, focus-visible,
  active and disabled states, a 44 px minimum touch target, and an accessible name.
- Mobile is designed, not shrunk: test 390 px and 1440 px at minimum; no horizontal overflow at 320 px.
- Motion: one entrance per hero, restrained reveals, hover micro-interactions; nothing loops for more
  than 5 s without a pause control; honour `prefers-reduced-motion` (content must never stay hidden).
- Accessibility: semantic landmarks, one `h1` per page, heading levels in order, labels on every field,
  focus trapped in dialogs and restored on close, `aria-live` for cart/wishlist confirmations,
  contrast ≥ 4.5:1 for text.

## 9. 3D rules (summary — README.md, "3D: live views and product imagery", has the overview)

- All three.js / R3F code lives in `src/components/three/**`, in `"use client"` files, loaded through
  `next/dynamic(..., { ssr: false })` from a Client Component, and only when near the viewport.
- At most two live WebGL canvases at once; unmount canvases that scroll far away. Dispose what you create.
- No network at runtime for 3D: no drei `Environment` presets, no drei `<Text>` default font, no CDN decoders.
  Lighting uses local Lightformers; decoders are served from `/public`.
- Every 3D surface has a non-WebGL fallback (a rendered still) for: no WebGL, context lost, load error,
  `prefers-reduced-motion`, and low-power devices. A missing model must never break a page.
- Never reference a model path that does not exist in `public/models/`.

### Live stages

A live stage is a 3D surface that swaps its still for a canvas: the home hero, One turn, Anatomy and
the product viewer. The runtime they share is in `src/components/three/canvas/`; the models and
their geometry plans are in `src/components/three/models/`.

- **Canvas slots.** A stage mounts WebGL only through `ManagedCanvas`, and only while it holds a
  slot: `useCanvasSlot(isWanted, isVisible)` (`canvas-registry.ts`). The site has
  `MAX_LIVE_CANVASES` = 2 slots; the seasonal effect's 2D canvas (`canvas[data-season-canvas]`) is
  not counted. A stage asks for a slot when it nears the viewport. It gives the slot back when it
  scrolls far away, unmounts or its route is hidden in `<Activity>`. A stage off screen keeps its
  slot only until a stage on screen is waiting. Without a slot, a stage shows its still.
- **`stage` and `compileKey`.** Give `ManagedCanvas` a `stage` name: it labels the `sotto:3d`
  performance marks (phases `boot`, `gate` and `ready`, with the program count) and the
  development warnings. Give it a `compileKey` for whatever changes the shader programs after
  mount (the colour or finish key). A new key runs the compile gate: the last frame stays on screen
  until the new programs have linked. Never change materials in a way the key does not follow.
- **Boot.** No frame is drawn before every program has linked. `PrecompileScene` compiles the
  scene, the environment, the shadow-depth variants and every warm-up source, waits for the
  programs to link in parallel, then draws one hidden warm frame. Anything drawn outside the scene
  (an override material, a full-screen pass, an offscreen pass) registers a warm-up source with
  `registerWarmup` (`warmup-registry.ts`). One stage boots at a time across the page: `boot-lock.ts`
  serves them in order and frees a stuck boot after `BOOT_LOCK_TIMEOUT_MS` (6 s). In development, a
  program that links in the first 10 frames after `ready` is logged as late. Colourway stand-ins,
  named `… (warm-up)`, are exempt.
- **Frames.** Canvases run `frameloop="demand"`, and `"never"` off screen. A stage where nothing
  changes draws 0 frames: invalidate on change, never use an `"always"` loop. Motion that needs a
  steady rate on a still camera (a spinning platter) uses `useFrameCap(isOn, fps)` (30 fps by
  default), never `gsap.ticker`.
- **Geometry.** Never build a model's geometry in one long task. Plan it in `geometry-plans.ts`, one
  `GeometryPlanEntry` per piece. Its `key` is exactly the key the component passes to
  `useDisposable` or `useDisposableRecord`. A piece too large for one short task (aim for 50 ms or
  less on a desktop) gives `steps` instead of `build`: a generator that yields between parts and
  returns the same value. The component runs the same generator through `completeSteps`.
  `prepareModel` and `preloadModel` (`prepare-model.ts`) build the plan one entry per background
  task, and the textures in the worker, before the model mounts.
- **Shared pieces.** Prebuilt pieces are shared and counted. Components take them through the two
  hooks, which call `holdPrebuilt`; two stages of one model (a viewer and its Anatomy) build them
  once. The store disposes a piece `PREBUILT_TTL_MS` (30 s) after its last holder lets go. Never
  dispose a prebuilt piece yourself.
- **Textures.** Procedural textures are built in the texture worker (`texture-worker.ts`, started
  by `texture-prewarm.ts`). Its modules stay free of three.js, React and the DOM; ESLint enforces
  this. The main thread only wraps and uploads the pixels. When the worker cannot start or fails,
  the same recipes run on the main thread, one per task, with the same pixels.
- **Motion and stills.** A scroll-driven section chooses its resting layout in CSS with the
  `motion-still:` variant (reduced motion, the appearance's reduced effects, no scripts), so the
  first paint is already right. `useStaticMotion()` is also true in an automated browser: use it
  only to stop motion that starts on its own, never to change the layout. Motion that starts on its
  own reads the visit's pause choice (`useMotionPaused`, `motion-pause-store.ts`, set by the hero's
  Pause motion button). Motion the visitor starts ignores it.
- **Re-rendering stills.** Each live stage has stills rendered from the same scene. After you change
  a model, a seed or the showcase framing, start the development server and re-render One turn's
  and Anatomy's stills: `npm run assets:render -- --kind turn,anatomy --only <slug> --force`. Use
  `--kind products` for the catalogue stills.
- **Budgets** (production build, desktop Chrome): the longest main-thread task while a stage goes
  live is 100 ms or less (aim for 50 ms); no program links after `ready`; at most 2 live canvases
  plus the seasonal one; 0 frames while nothing changes; no layout shift from a stage; each stage's
  scene chunk is 15 KB gzip or less beyond the shared three.js chunks.

## 10. Verifying your work

1. `npx eslint <your paths>` → 0 errors. 2. `npm run typecheck` → no errors in your files.
3. `npx vitest run <your tests>` when you wrote logic. 4. For anything visible: screenshot it with
   `node scripts/dev/shot.mjs <route> <scratch>/name.png` (and `--mobile`), **open the PNG and look at it**,
   check the JSON for `consoleErrors`, `pageErrors`, `failedRequests`, `horizontalOverflowPx: 0`. Iterate until it
   looks deliberate. Keep screenshots out of the repository (use the OS temp folder).
5. Report honestly: what you built, what you verified and how, what you could not verify, what is unfinished,
   and any change you need from another owner. Do not claim something works unless you exercised it.

## 11. Demo honesty

This is a demo store. Product, price, review and customer data are fictional and labelled as such
(footer notice, checkout notice, README). Payments never pretend to be real: without Stripe test keys the
checkout uses the demo provider and says so on screen. Contact details use `.example` domains.
