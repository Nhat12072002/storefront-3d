# Next.js 16.5 rulebook for storefront-3d

Status: **v2, lab-verified (2026-12-08)**. Marks:
- **[lab]** = reproduced with `next build` / `next start` in a throwaway next@16.5.1 project that uses this
  repo's exact `next.config.ts`. Quoted errors are verbatim from those builds (route names are the lab's).
- **(unverified)** = from the docs only; not reproduced in the lab.
- No mark = taken directly from the cited doc.

Every `docs:` path is relative to `node_modules/next/dist/docs/` (index: `llms.txt`). If this file and
those docs disagree, the docs win: fix this file. Never code from memory of Next 13-15.

## 0. Baseline (do not change)

- next 16.5.1, react 19.3.1, TS 5.9. Turbopack runs `next dev` and `next build` (no `--turbopack` flag).
  `next.config.ts` keeps `cacheComponents: true` + `partialPrefetching: true`, and Tailwind through
  `turbopack.rules['*.css'].loaders = ['@tailwindcss/turbopack']`.
  docs: app/api-reference/config/next-config-js/cacheComponents.md, app/guides/upgrading/version-16.md
- Node >= 20.9, TS >= 5.1. docs: app/guides/upgrading/version-16.md#nodejs-runtime-and-browser-support
- Cache Components needs the Node.js runtime. Never export `runtime`, not even `'nodejs'` (compile
  error [lab], section 3). docs: app/api-reference/config/next-config-js/cacheComponents.md
- `next build` type-checks (a TS error fails it [lab]) but does not lint; `next lint` is removed. Run
  `npm run lint` (ESLint flat config). docs: app/guides/upgrading/version-16.md#next-lint-command
- A `webpack` key in `next.config.ts` fails the Turbopack build. Do not add one.
  docs: app/guides/upgrading/version-16.md#turbopack-by-default
- `next dev` writes to `.next/dev`; a lockfile blocks a second `next dev`/`next build` on one project.
  docs: app/guides/upgrading/version-16.md#concurrent-dev-and-build
- Read the route table after every build [lab]: `○ (Static) prerendered as static content`,
  `◐ (Partial Prerender) prerendered as static HTML with dynamic server-streamed content`,
  `ƒ (Dynamic) server-rendered on demand`. `Revalidate`/`Expire` columns show the `cacheLife`
  (`'hours'` prints `1h 1d`). A page that must show live data but prints `○` is frozen at build time.

## 1. Cache Components: what renders where

Nothing is cached unless you write `'use cache'`, yet every route must produce a **static shell**
(Partial Prerendering is the default). During prerender each component falls into one row:

| Component does | Outcome | Required action |
| --- | --- | --- |
| Static JSX, imports, pure compute | static shell | none |
| Awaits a `'use cache'` fn with normal lifetime | static shell (`○ /b 1h 1d` [lab]) | set `cacheLife` |
| `cookies()`, `headers()`, `searchParams`, `params` without `generateStaticParams`, `connection()` | request time | reader inside `<Suspense>` [lab] |
| Uncached async I/O: `fetch`, network DB, timers | request time | `<Suspense>` [lab] or `'use cache'` |
| Sync-driver I/O: local SQLite via `@libsql/client` or Prisma + `adapter-libsql`, `node:sqlite` | **baked into the shell at build, no error** [lab] | `await io()` first, or `'use cache'` + tags |
| `Date.now()`, `new Date()`, `Math.random()`, `crypto.randomUUID()` | build error, even inside `<Suspense>` [lab] | `await io()` first (inside `<Suspense>`), or `'use cache'` |

docs: app/getting-started/caching.md, app/getting-started/caching.md#predictable-values, messages/blocking-route.md

- Missing boundary: `next build` fails with `Next.js encountered uncached or runtime data during
  prerendering` [lab] (full text in section 16). `next dev` shows a blocking-route insight and still
  renders (unverified). docs: messages/blocking-prerender-dynamic.md, app/guides/migrating-to-cache-components.md#following-validation
- `<Suspense>` alone does not make a sync read dynamic: `Date.now()` in a suspended async component
  still failed [lab]. Put `await io()` (`next/cache`) or `await connection()` (`next/server`) before
  it; the route then builds as `◐` [lab]. docs: app/api-reference/functions/io.md
- Prefer `io()`: same as `connection()` outside caches, a no-op inside `'use cache'` (where
  `connection()` throws). Client Components: `use(io())` before `Date.now()`.
  docs: app/api-reference/functions/io.md#how-io-differs-from-connection
- With Partial Prefetching, `cookies()`/`headers()` may resolve during a runtime prefetch, so a
  time/random read after them can still error inside `<Suspense>`. Add `await io()` before it.
  docs: app/api-reference/functions/io.md#synchronous-io-after-request-data
- Push dynamic reads down. Never `await params`/`searchParams`/`cookies()` at the top of a layout or
  page: pass the promise to an async child inside `<Suspense>` [lab: `◐ /d-ok`, `◐ /a-ok`].
  docs: app/getting-started/caching.md#maximizing-the-static-shell
- `loading.tsx` is a `<Suspense>` at the segment edge; inline `<Suspense>` can sit anywhere.
  docs: app/api-reference/file-conventions/loading.md
- Cache thresholds: `revalidate: 0`, `expire` < 5 min, or `stale` < 30 s turn a cached scope into a
  request-time hole (needs `<Suspense>`). `stale` 30 s-5 min: prerendered but not in the App Shell.
  Only the preset `'seconds'` crosses a threshold. docs: app/api-reference/functions/cacheLife.md#prerendering-behavior
- Escape hatch `export const instant = false` (page/layout) allows a blocking route: top-level
  `await cookies()` then built as `ƒ` and served the cookie [lab]. It does not silence `new Date()`
  (same Date error [lab]). Needs a reviewer's OK. docs: app/api-reference/file-conventions/route-segment-config/instant.md
- Navigation keeps old routes mounted in React `<Activity mode="hidden">`: `useState`, inputs,
  `useActionState` results and open dropdowns survive back/forward. Reset them explicitly.
  docs: app/api-reference/config/next-config-js/cacheComponents.md#navigation-with-activity, app/guides/preserving-ui-state.md
- `<html>` attributes from cookies (theme, lang): inline `<script>` in `<head>`, not a server read.
  docs: app/guides/preventing-flash-before-hydration.md
- Crawlers get a blocking render with metadata in `<head>`. docs: app/getting-started/caching.md#bots-and-crawlers

```tsx
// DO: layout stays static; only the heading streams (same shape as lab route /d-ok: ◐)
export default function Layout({ children, params }: LayoutProps<'/shop/[slug]'>) {
  return (
    <div>
      <Suspense fallback={<h1>Loading...</h1>}>
        <SlugHeading params={params} /> {/* async component; awaits params itself */}
      </Suspense>
      {children}
    </div>
  )
}
// DON'T: `await params` / `await cookies()` at the layout top: blocking build error [lab]
```

## 2. `use cache`, `use cache: private`, `cacheLife`, `cacheTag`

- `'use cache'` is the first statement of an **async** function/component, or the top of a file
  (then every export must be async). docs: app/api-reference/directives/use-cache.md
- Import `cacheLife`, `cacheTag` from `next/cache` (no `unstable_` prefix). Outside a cache scope the
  prerender fails [lab]: ``Route "/cl-bad": `cacheLife()` can only be called inside a `"use cache"` or
  `"use cache: private"` function.`` docs: app/api-reference/functions/cacheLife.md, messages/cache-life-outside-use-cache.md
- Always set `cacheLife` explicitly. Presets (stale / revalidate / expire): `default` 5m/15m/never,
  `seconds` 30s/1s/1m, `minutes` 5m/1m/1h, `hours` 5m/1h/1d, `days` 5m/1d/1w, `weeks` 5m/1w/30d,
  `max` 5m/30d/1y. Custom profiles go in `next.config.ts` `cacheLife: {...}`.
  docs: app/api-reference/functions/cacheLife.md#preset-cache-profiles
- An outer `'use cache'` without `cacheLife` around an inner `cacheLife('seconds')` fails [lab]:
  ``A nested `"use cache"` with a short `expire` (under 5 minutes) is inside an outer `"use cache"`
  that has no `cacheLife()`.`` Fix: explicit `cacheLife` on the outer scope.
  docs: messages/nested-use-cache-no-explicit-cachelife.md
- Cache key = function id + serialized args + captured closure vars + code hash + env vars read.
  docs: app/api-reference/directives/use-cache.md#cache-keys
- Serializable args/returns: primitives, plain objects, arrays, `Date`, `Map`, `Set`, TypedArray,
  ArrayBuffer, JSX. [lab]: `Date` (`instanceof Date` true), `BigInt`, `Map`, `Set` survive. A class with
  `toJSON` does **not** error: Prisma `Decimal` came back as the string `"19.99"` while TypeScript
  still typed it `Decimal` [lab]. Return explicit DTOs. docs: app/api-reference/directives/use-cache.md#serialization
- `children`/Server Actions may pass through a cached component if the body never inspects them.
  docs: app/api-reference/directives/use-cache.md#pass-through-non-serializable-arguments
- Errors thrown inside a cached function lose their class and custom props (`instanceof` fails).
  Return `{ ok: false, code }` for expected failures. docs: app/api-reference/directives/use-cache.md#thrown-errors
- No `cookies()`, `headers()`, `searchParams` inside `'use cache'`, also not in helpers it calls. Build
  error [lab]: ``Route "/uc-cookies": `cookies()` can't be read inside `"use cache"`. Read it outside
  the cached function and pass what you need as an argument.`` On a fully dynamic route this may only
  fail under `next start` (unverified). docs: messages/next-request-in-use-cache.md
- Never pass request promises (`params`, `searchParams`, `cookies()`) into a cached function: the build
  hangs ~54 s, then `A "use cache" function took too long during prerendering` (unverified).
  docs: app/api-reference/directives/use-cache.md#build-hangs-cache-timeout
- `React.cache` values set outside a cached scope are invisible inside it. Use arguments.
  docs: app/api-reference/directives/use-cache.md#reactcache-isolation
- Runtime store: in-memory LRU per server instance; `'use cache: remote'` = shared durable handler.
  The client router keeps results for `stale` (min 30 s). docs: app/api-reference/directives/use-cache.md#runtime-caching-considerations
- `cacheTag('a', 'b')`: max 128 tags per call, 256 chars each, case-sensitive. Keys and tags are
  stored in plain text: tag by id, never by email/token. docs: app/api-reference/functions/cacheTag.md
- `'use cache: private'`: may read `cookies()`/`headers()`/`searchParams`; reused within one request,
  kept in the browser for `stale`, never stored server-side, excluded from the shell: call it under
  `<Suspense>` ([lab] `cacheLife({ stale: 60 })` + `cacheTag` + cookies: `◐ /private`). Not in
  `generateStaticParams`, no `connection()`. Nesting it inside `'use cache'` fails [lab]:
  ``Route "/nest": `"use cache: private"` can't be nested inside `"use cache"` because a shared cached function can't depend on private request data.``
  docs: app/api-reference/directives/use-cache-private.md, messages/use-cache-private-composition.md
- Old caching (`fetch` with `next: { revalidate, tags }`, `unstable_cache`, `unstable_noStore`): do not
  add. Wrap `fetch` in a `'use cache'` helper. docs: app/guides/migrating-to-cache-components.md#fetch-cache-options
- Verbose cache logs: `NEXT_PRIVATE_DEBUG_CACHE=1 npm run dev`. docs: app/api-reference/directives/use-cache.md#verbose-logging

## 3. Route Segment Config under `cacheComponents`

| Export | Status here | Use instead |
| --- | --- | --- |
| `dynamic` (any value) | compile error [lab] | delete. `'force-static'` -> `'use cache'` + `cacheLife('max')` |
| `revalidate` | compile error [lab] | `'use cache'` + `cacheLife(...)`; `revalidate = 0` -> delete |
| `fetchCache` | compile error [lab] | `'use cache'` around the fetches |
| `dynamicParams` | compile error [lab] | delete; unknown slug -> `notFound()` |
| `runtime` (even `'nodejs'`) | compile error [lab] | delete |
| `experimental_ppr` | removed in 16 | delete |
| `preferredRegion` | deprecated | delete |
| `maxDuration` | ok | page value also caps that page's Server Actions |
| `instant` (16.3) | `true` / `false` / `{ level: 'warning' }` | `false` = blocking route allowed [lab] |
| `prefetch` (16.3) | `'partial'` / `'force-disabled'` | never write `'auto'` |
| `ensureStatic` (16.4) | `'shell'` / `'prefetch'` / `'navigation'` / `false` | build-validated static output |

docs: app/api-reference/file-conventions/route-segment-config/index.md (+ one page per option),
app/guides/migrating-to-cache-components.md

Exact compile-step error [lab] (same text for `revalidate`, `fetchCache`, `dynamicParams`, `runtime`):

```
Error: Turbopack build failed with 1 error:
./src/app/seg-dynamic/page.tsx:1:14
Error: Route segment config "dynamic" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components
```

- `instant`, `prefetch`, `ensureStatic` cannot be exported from a `'use client'` file. Keep `page.tsx`
  a Server Component. docs: app/api-reference/file-conventions/route-segment-config/instant.md#client-component-pages
- `ensureStatic = 'navigation'` rejects uncached data, runtime data and short `cacheLife` even inside
  `<Suspense>`, and requires `generateStaticParams` with >= 1 complete param set.
  docs: app/api-reference/file-conventions/route-segment-config/ensureStatic.md

## 4. Invalidation after mutations

```ts
import { updateTag, revalidateTag, revalidatePath, refresh } from 'next/cache'
updateTag(tag: string): void          // Server Actions only. Expires now; next read waits for fresh data
revalidateTag(tag: string, profile: string | { expire?: number }): void // Actions + Route Handlers
revalidatePath(path: string, type?: 'page' | 'layout'): void // type REQUIRED for '/p/[slug]' patterns
refresh(): void                       // Server Actions only. Re-runs uncached work; invalidates nothing
```

docs: app/api-reference/functions/updateTag.md, revalidateTag.md, revalidatePath.md, refresh.md
[lab: all four, both `revalidateTag` profiles and a final `redirect()` build in one action file]

- `revalidateTag(tag)` with one argument fails the build's type check [lab]:
  `error TS2554: Expected 2 arguments, but got 1.` Use `'max'` (stale-while-revalidate) or `{ expire: 0 }`.
  docs: messages/revalidate-tag-single-arg.md
- `updateTag` in a Route Handler returns HTTP 500 [lab]: `Error: updateTag can only be called from
  within a Server Action. To invalidate cache tags in Route Handlers or other contexts, use
  revalidateTag instead.` `revalidateTag(tag, 'max')` in the same handler works [lab]. `refresh` is
  also action-only. None work in Client Components or Proxy. docs: app/api-reference/functions/updateTag.md
- In an action, `updateTag`, `revalidatePath` and `refresh` re-render the current route in the action
  response; `revalidateTag(tag, 'max')` does not. None of them throw (unlike `redirect`).
  docs: app/guides/server-actions.md, app/api-reference/functions/updateTag.md#client-cache-behavior
- Revalidation is lazy: entries rebuild on the next request. docs: app/api-reference/functions/revalidateTag.md
- `revalidatePath` targets the route file; `revalidatePath('/', 'layout')` purges everything
  (emergency only). docs: app/api-reference/functions/revalidatePath.md

| Event | Where | Call |
| --- | --- | --- |
| Admin saves product | Server Action | `updateTag(\`product:${id}\`)` + `updateTag('products')`, then `redirect()` |
| Customer adds/removes cart item | Server Action | cart cached by id: `updateTag(\`cart:${cartId}\`)`; cart read uncached: `refresh()` |
| Cookie set/deleted in an action | Server Action | nothing extra; the action response carries the new UI (docs: app/api-reference/functions/cookies.md) |
| Stripe/CMS webhook, cron | Route Handler | `revalidateTag('products', 'max')`, or `{ expire: 0 }` when stale data is wrong |

## 5. Data access with Prisma (libSQL adapter)

- [lab] Prisma 7.10.1 (`prisma-client` generator, output `src/generated/prisma`) with
  `new PrismaClient({ adapter: new PrismaLibSql({ url: 'file:./x.db' }) })` in a `server-only` module
  bundles and runs under Turbopack with **no** `serverExternalPackages` entry. Add one only if a build
  reports a bundling error. docs: app/api-reference/config/next-config-js/serverExternalPackages.md
- `import 'server-only'` is the first line of every module touching Prisma, secrets or the session.
  docs: app/getting-started/server-and-client-components.md, app/guides/data-security.md
- **Trap [lab]: a naked Prisma read is frozen at build.** The local SQLite driver is synchronous, so
  Next treats the read as a predictable value, not uncached data. `await prisma.product.count()` at the
  top of a page built with **no error** as `○`; inside `<Suspense>` also `○`. After a row was
  inserted, `next start` kept serving the build-time count. With `await io()` before the query the
  route built as `◐` and showed the fresh count.
  docs: app/getting-started/caching.md#predictable-values, app/api-reference/functions/connection.md#synchronous-database-drivers
- Rule: every Prisma read is exactly one of: (a) shared data (catalog, categories, CMS) inside
  `'use cache'` + `cacheLife` + `cacheTag`, invalidated by tag (section 4); (b) per-request data
  (stock, cart, orders, admin tables): `await io()` first, rendered under `<Suspense>`.
  A remote libSQL/Turso URL turns the naked read into the section 16 blocking error instead (unverified).
- [lab] `findMany()` rows through `'use cache'`: `DateTime` stays `Date`, `BigInt` stays `bigint`,
  `Decimal` becomes a `string` typed as `Decimal`. Map rows to DTOs inside the cached function
  (`price: p.price.toString()` or integer cents). Never pass Prisma rows to Client Components.
  docs: app/api-reference/directives/use-cache.md#serialization, app/guides/data-security.md
- Never export a cached getter that accepts `userId` from the caller. Export a getter that resolves
  the user first and calls an unexported cached function.
  docs: app/guides/authentication-with-cache-components.md#step-4-cache-session-derived-data
- `generateStaticParams` and cached reads run during `next build`: the DB must be reachable then [lab].
  docs: app/api-reference/functions/generate-static-params.md

```ts
// src/lib/catalog.ts (adapt field types to the real schema)
import 'server-only'
import { cacheLife, cacheTag, io } from 'next/cache'
import { prisma } from '@/lib/prisma'

export async function getProduct(slug: string) {      // shared: static shell, tag-invalidated
  'use cache'
  cacheLife('hours')
  cacheTag('products', `product:${slug}`)
  const p = await prisma.product.findUnique({ where: { slug } })
  return p && { id: p.id, slug: p.slug, name: p.name, price: p.price.toString(), createdAt: p.createdAt }
}

export async function getStock(slug: string) {        // per-request: render under <Suspense>
  await io()
  const p = await prisma.product.findUnique({ where: { slug }, select: { stock: true } })
  return p?.stock ?? 0
}
```

## 6. Auth with Cache Components

- Session read and user lookup are request data: always under `<Suspense>`. Give the user lookup a
  lifetime with `'use cache: private'` so it can join prefetches; `redirect()` inside is fine (it throws,
  nothing is cached). docs: app/guides/authentication-with-cache-components.md#step-1-read-the-current-user

```ts
// src/lib/auth.ts
import 'server-only'
import { redirect } from 'next/navigation'
export async function getCurrentUser() {
  'use cache: private'
  const { userId } = await getSession() // reads (await cookies()).get('session')
  if (!userId) redirect('/login')
  const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true } })
  if (!u) redirect('/login')
  return u
}
```

- In this repo the user lookup also reads the account's staff access (`src/lib/auth/session.ts`), and the
  admin authorizes on that staff snapshot (role and permission keys, `src/lib/auth/access.ts`), never on
  `User.role`: the column only mirrors "active Owner" so a rollback to 0.3.2 fails closed.
- Two render reads, two lifetimes. The store's read (`readSessionForRender`) keeps `cacheLife('minutes')`:
  content joins the signed-in App Shell only with a `stale` of at least 5 min, so the header can be
  prefetched.
  The admin's staff snapshot (`readStaffSnapshotForRender`) uses `cacheLife('seconds')`: its `expire` of
  1 min keeps it out of prerenders and out of the App Shell, so UI that depends on a permission is never
  served as a cached loading state, and the browser reuses it for 30 s at most. Render it under
  `<Suspense>`. Actions and Route Handlers use neither: they read the session uncached.
  docs: app/api-reference/functions/cacheLife.md#prerendering-behavior, app/glossary.md#app-shell
- Header account button and cart badge: small async components inside `<Suspense>` in the layout;
  the rest stays in the shell. [lab] Badge reading cookies in `<Suspense>`: `◐`, shell = header +
  fallback, `Cookie: cart=5` streamed `5`; awaiting `cookies()` at the layout top failed the build.
  docs: app/guides/authentication-with-cache-components.md#step-2-show-the-user-without-blocking-the-page

```tsx
<header>
  <Logo /> <Nav />
  <Suspense fallback={<AccountButtonSkeleton />}><AccountButton /></Suspense>
  <Suspense fallback={<CartBadge count={null} />}><CartCount /></Suspense>
</header>
```

- Client Components get the user through a promise in context + `use()`; never import the DAL.
  docs: app/guides/authentication-with-cache-components.md#step-3-share-the-user-across-components
- Protect `/account/*` and `/admin/*` in the **page or leaf component** via DAL helpers
  (`requireUser()`, `requireStaff()`, `requirePermission()` that `redirect`/`notFound`) [lab:
  `requireUser()` in a suspended child built as `◐ /account`]. A layout check is not enough: layouts do
  not re-run on navigation. docs: app/guides/authentication.md#layouts-and-auth-checks
- Proxy does optimistic cookie-presence redirects. Avoid DB lookups there: it runs on every matched
  request, prefetches included, and RSC requests look like page loads to it. One exception: on
  `/admin/**` it reads the session once, with the account's staff access, and evaluates the admin's path
  rules (`decideAdminRequest` in `src/components/admin/shell/admin-sections.ts`), because a status code
  (404 for a customer, or for staff whose role does not open the path) can only be set before streaming
  starts. The same read sends a disabled account to sign in and staff with a password change due to
  their account settings.
  docs: app/guides/authentication.md#optimistic-checks-with-proxy-optional,
  app/api-reference/file-conventions/loading.md#status-codes, file-conventions/proxy.md (RSC requests)
- Re-verify the session and the permission inside **every** Server Action and Route Handler
  (`authorize()`, `authorizeRequest()` in `src/lib/auth/access.ts`).
  docs: app/guides/authentication.md#server-actions, app/guides/data-security.md
- Personalized navigations stay instant if `stale` >= 30 s; links to `/account/orders/[id]` need
  `prefetch={true}` to prefetch URL data. docs: app/guides/authentication-with-cache-components.md#step-6-make-authenticated-navigations-instant

## 7. `proxy.ts` (replaces `middleware.ts`)

- File: `src/proxy.ts` (same level as `src/app`). One per project. Export `function proxy(req)` or a
  default export, plus optional `export const config = { matcher }` (constant literals only).
  [lab] Build prints `ƒ Proxy (Middleware)`; `/account` without a session cookie returned `307` to
  `/login?next=%2Faccount`. docs: app/api-reference/file-conventions/proxy.md
- Runtime is always Node.js. Adding `runtime` to `config` fails the build [lab]: `Route segment config
  is not allowed in Proxy file at "./src\proxy.ts". Proxy always runs on Node.js runtime.`
  docs: app/api-reference/file-conventions/proxy.md#runtime, messages/middleware-to-proxy.md
- `src/middleware.ts` still builds but warns [lab]: `The "middleware" file convention is deprecated.
  Please use "proxy" instead.` Never create it. Migrate: `npx @next/codemod@canary middleware-to-proxy .`;
  `skipMiddlewareUrlNormalize` is now `skipProxyUrlNormalize`. docs: app/guides/upgrading/version-16.md#middleware-to-proxy
- Allowed: redirect, rewrite, set headers/cookies, respond directly, `event.waitUntil()`. Not effective:
  `'use cache'`, `'use server'`, fetch cache options. Throws: `cacheLife`/`cacheTag`. Not callable:
  `revalidateTag`/`revalidatePath`. docs: app/getting-started/proxy.md#limitations
- Without a matcher, Proxy runs on `_next/static`, `_next/image` and `public/` files too.
- Server Actions are POSTs to the page route: an excluded path also skips its actions. Never rely on
  Proxy for action auth. docs: app/api-reference/file-conventions/proxy.md#execution-order

```ts
// src/proxy.ts  [lab: builds, 307 redirect verified]
import { NextResponse, type NextRequest } from 'next/server'
export function proxy(req: NextRequest) {
  if (!req.cookies.get('session')?.value) {
    return NextResponse.redirect(new URL(`/login?next=${req.nextUrl.pathname}`, req.url))
  }
  return NextResponse.next()
}
export const config = { matcher: ['/account/:path*', '/admin/:path*'] }
```

- This repo's matcher also lists `/cart`, `/wishlist`, `/contact` and `/checkout/:path*`, which are open
  to guests and only marked `private, no-store` there. It leaves `/api/admin/**` out: those handlers
  check for themselves (`authorizeRequest()`) and answer a bare 404.

## 8. Server Actions and forms

- A `'use server'` file exports only async functions (`export type` is fine [lab]). Exporting a const
  fails the compile [lab]: `Only async functions are allowed to be exported in a "use server" file.`,
  and every client importer then fails with `Export ok doesn't exist in target module`. Put zod
  schemas and constants in a plain module. docs: app/api-reference/directives/use-server.md
- [lab] Built: `useActionState<State, FormData>(action, initial)` -> `[state, formAction, pending]`
  with action signature `(prevState, formData)`; `useFormStatus` from `react-dom` in a child of the
  `<form>`; `useOptimistic` called inside the form action; an action that sets a cookie and calls
  `updateTag` + `refresh()`. Return plain-object validation errors. docs: app/guides/forms.md
- `redirect()`/`notFound()` throw: call them after `try/catch`, never inside it. In actions `redirect`
  defaults to `push`; never call it in client event handlers (unverified at runtime).
  docs: app/api-reference/functions/redirect.md
- Actions are public POST endpoints: validate input (zod), re-check the session and the permission in
  each one, accept ids (not objects) and derive identity from the session. Admin actions call
  `authorize(requirement)` before they parse. docs: app/guides/server-actions.md, app/guides/data-security.md
- This repo's proxy lets every request other than GET and HEAD through, so it never gates an action.
  An admin action refused by `authorize` returns FORBIDDEN through `refused()`
  (`src/actions/admin/refused.ts`), which calls `refresh()` to re-render the page without the control
  the role has lost.
- Built-in protection: CSRF check of `Origin` vs `Host` (proxy/CDN domains go in
  `experimental.serverActions.allowedOrigins`); body limit 1 MB (`experimental.serverActions.bodySizeLimit`,
  raise it for admin image uploads). Multi-instance deploys need one `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`.
  docs: app/guides/server-actions.md
- Cookies can be set/deleted only in Server Actions and Route Handlers, never during render.
  docs: app/api-reference/functions/cookies.md
- `<Form>` (`next/form`): string `action` = GET navigation + prefetch (search box) [lab]; function
  `action` = plain React form; no `method`/`encType`/`target`. docs: app/api-reference/components/form.md

```tsx
'use client' // verified shape [lab]
import { useActionState, useOptimistic } from 'react'
import { useFormStatus } from 'react-dom'
import { addToCart, type CartState } from './actions'
function Submit() { const { pending } = useFormStatus(); return <button disabled={pending}>Add</button> }
export function CartForm({ count }: { count: number }) {
  const [state, formAction] = useActionState<CartState, FormData>(addToCart, { ok: true })
  const [optimistic, add] = useOptimistic(count, (s, n: number) => s + n)
  return (
    <form action={(fd) => { add(Number(fd.get('qty') ?? 1)); formAction(fd) }}>
      <p>Cart: {optimistic}</p> <input name="qty" defaultValue="1" />
      {state.errors?.qty && <p role="alert">{state.errors.qty[0]}</p>}
      <Submit />
    </form>
  )
}
```

## 9. Partial Prefetching (`partialPrefetching: true`) and `<Link>`

- Default `<Link>` (unset/`"auto"`/`"shell"`/`null`) prefetches the destination's **App Shell**: static +
  cached content plus session data from `cookies()`/`headers()`. docs: app/getting-started/caching.md#prefetching
- `prefetch={true}` (alias `"prefetch"`) also resolves URL data (`params`, `searchParams`) and the cached
  content behind it. One server render per visible link: use for product cards and search results that
  must open instantly, not for footer links. `"navigation"` (16.5) also renders content deferred with
  `navigation()` from `next/cache` (one render per user per link). docs: app/api-reference/components/link.md#prefetch
- Links to `generateStaticParams`-unlisted pages need `prefetch={true}` for a URL-specific prefetch.
  docs: app/guides/incremental-static-regeneration-cache-components.md#at-runtime
- `prefetch={false}` disables it; `export const prefetch = 'force-disabled'` caps a segment (rarely
  visited auth pages). docs: app/api-reference/file-conventions/route-segment-config/prefetch.md
- Prefetching runs only in production: judge navigation speed with `next build && next start`.
  docs: app/api-reference/components/link.md#prefetch, app/api-reference/config/next-config-js/partialPrefetching.md

## 10. Routing APIs

- `params`, `searchParams`, `cookies()`, `headers()`, `draftMode()` are Promises; sync access was removed
  in 16. docs: app/guides/upgrading/version-16.md#async-request-apis-breaking-change
- Type with the global helpers (no import): `PageProps<'/products/[slug]'>`, `LayoutProps<'/shop'>`,
  `RouteContext<'/api/orders/[id]'>` [lab]. The literal must be an existing route, else
  `error TS2344: Type '"/d-bad"' does not satisfy the constraint 'AppRoutes'.` (`'LayoutRoutes'` for
  `LayoutProps`) [lab]. Route groups are not part of the literal. docs: app/guides/upgrading/version-16.md#migrating-types-for-async-request-time-apis
- `await searchParams` or `await params` (no `generateStaticParams`) at the top of a page fails the
  build [lab]. Pass the promise into a child inside `<Suspense>` [lab: `◐`].
- `generateStaticParams` returning `[]` fails at "Collecting page data" [lab]: `When using Cache
  Components, all generateStaticParams functions must return at least one result.` If the DB may be
  empty, return a placeholder and `notFound()` it. docs: messages/empty-generate-static-params.md
- With `generateStaticParams`, awaiting `params` at the top builds (listed slugs `○`, the `[slug]`
  shell `◐`) [lab]. Still keep `params` inside `<Suspense>` so the App Shell stays URL-independent.
  An unlisted slug renders at request time (200 [lab]), then is cached (ISR).
  docs: app/guides/incremental-static-regeneration-cache-components.md
- `notFound()` called under `<Suspense>` (normal with Cache Components) returns **HTTP 200** with
  `<meta name="robots" content="noindex">` and the not-found UI [lab]; an unmatched URL returns 404 [lab].
  404 status needs the check to run before streaming starts. docs: app/api-reference/file-conventions/not-found.md, app/api-reference/file-conventions/loading.md#status-codes
- Root `src/app/not-found.tsx` (Server Component, no props) serves both cases [lab]; it ships with every
  route, so keep it light. docs: app/api-reference/file-conventions/not-found.md
- `error.tsx`/`global-error.tsx`: `'use client'`, props `{ error: unknown; retry: () => void }` [lab].
  `retry` (16.3) re-fetches; `reset` only clears state. Narrow `error instanceof Error` before `digest`.
  `global-error.tsx` renders its own `<html><body>`, no `metadata`. docs: app/api-reference/file-conventions/error.md
- `generateMetadata` awaiting `params` and a cached getter built on a listed route [lab]. Cache its DB
  reads with `'use cache'`; it cannot be wrapped in `<Suspense>`.
  docs: app/api-reference/functions/generate-metadata.md#with-cache-components
- Set `metadataBase` in the root layout `metadata`. Without it the build warns `metadataBase property in
  metadata export is not set` and `og:image` points at `http://localhost:3000` [lab].
  docs: app/api-reference/functions/generate-metadata.md#metadatabase
- `opengraph-image.tsx` in `[slug]`: `params: Promise<{ slug: string }>`. It built as
  `ƒ /e/[slug]/opengraph-image` (rendered per request, even for listed slugs) and returned `200 image/png`
  [lab]. Read data through a cached getter. docs: app/api-reference/file-conventions/metadata/opengraph-image.md
- `sitemap.ts` with `new Date()` and no cache: `ƒ /sitemap.xml`, no error, regenerated per request [lab].
  With `'use cache'` + `cacheLife('hours')`: `○ /sitemap.xml 1h 1d` [lab]. `generateSitemaps` ids arrive
  as `Promise<string>`. Static `robots.ts`: `○ /robots.txt` [lab].
  docs: app/guides/migrating-to-cache-components.md#sitemaps-that-read-the-current-time-or-random-values, app/api-reference/file-conventions/metadata/robots.md
- Parallel route slots require `default.tsx`. docs: app/guides/upgrading/version-16.md#parallel-routes-defaultjs-requirement
- JSON-LD: render `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html:
  JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />` in the page. docs: app/guides/json-ld.md

## 11. Client-only libraries (React Three Fiber, three.js, gsap, motion)

- `<Canvas>` and anything touching `window`/`document`/WebGL lives in a `'use client'` file.
- `next/dynamic` with `ssr: false` in a Server Component fails the compile [lab]: ``Error: `ssr: false`
  is not allowed with `next/dynamic` in Server Components. Please move it into a Client Component.``
  docs: app/guides/lazy-loading.md
- [lab] `'use client'` wrapper with `dynamic(() => import('./canvas'), { ssr: false, loading: () => <p>Loading 3D...</p> })`,
  where `canvas.tsx` reads `window` at module scope: builds `○`, the shell HTML contains the `loading` UI.
- `use(browser())` (React 19.3, `import { browser } from 'react-dom'`) inside `<Suspense>` skips server
  rendering for one component, but its module is still imported on the server: libraries that touch
  `window` at module top still need `ssr: false`. docs: app/guides/single-page-applications.md#rendering-components-only-in-the-browser
- Client Components reading `Date.now()`/`Math.random()` during render need `<Suspense>` + `use(io())`.
  docs: messages/blocking-prerender-current-time-client.md, app/api-reference/functions/io.md
- `useSearchParams()` outside `<Suspense>` fails the build [lab]: ``Next.js encountered URL data
  `useSearchParams()` in a Client Component outside of `<Suspense>`.`` `usePathname`/`useParams` in a
  shared layout above dynamic routes need one too. docs: messages/blocking-prerender-client-hook.md
- View transitions need no config since 16.3. docs: app/guides/upgrading/version-16.md#other-experimental-flags-removed-in-nextjs-16

## 12. `next/image` and `next/font`

- `priority` is deprecated. LCP hero: `preload` [lab: a PNG emitted `<link rel="preload" as="image"
  imageSrcSet=...>` and no lazy loading], or `loading="eager"` + `fetchPriority="high"` [lab: rendered
  as-is]. An SVG with `preload` emitted no preload link [lab]; use a raster hero. A plain `<Image>`
  renders `loading="lazy"` [lab]. docs: app/api-reference/components/image.md#priority
- `images.qualities` defaults to `[75]`; another `quality` is coerced to the nearest allowed value
  with no build error [lab: `quality={90}` built]. Add values to `qualities` first.
  docs: app/api-reference/components/image.md#qualities
- Local `src` with a query string needs `images.localPatterns` with `search`.
  docs: app/guides/upgrading/version-16.md#local-images-with-query-strings-breaking-change
- Defaults changed: `minimumCacheTTL` 4 h, `imageSizes` without 16, `maximumRedirects` 3, local IPs
  blocked. `images.domains` and `next/legacy/image` are deprecated.
  docs: app/guides/upgrading/version-16.md#nextimage-changes
- `fill` needs a positioned parent and `sizes`; with `sizes` the srcset lists 256w-3840w [lab]. SVG
  `src` is served unoptimized automatically. docs: app/api-reference/components/image.md#sizes
- `next/font`: keep the root-layout pattern (`Geist({ variable: '--font-geist-sans', subsets: ['latin'] })`
  class on `<html>`, mapped in `@theme inline { --font-sans: var(--font-geist-sans); }`) [lab: builds].
  Google fonts are downloaded at build and self-hosted; `localFont` paths are relative to the calling
  file. docs: app/getting-started/fonts.md, app/api-reference/components/font.md

## 13. Route Handlers, env vars, `after()`

- `GET` handlers prerender like pages. [lab] A `GET` returning a cached helper: `○ /api/static 1h 1d`;
  a `GET` reading cookies: `ƒ`. `'use cache'` cannot go on the `GET` export itself. Reading request
  data bails out by **throwing**: do not swallow it in `try/catch`.
  docs: app/guides/migrating-to-cache-components.md#route-handlers-get
- `RouteContext<'/api/x/[id]'>` types the second argument; `ctx.params` is a Promise [lab].
  docs: app/api-reference/file-conventions/route.md
- `after(cb)` from `next/server` runs after the response [lab: logged after a `GET` with `connection()`].
  Server Components: read `cookies()`/`headers()` before `after`, close over the values (inside the
  callback they work only in Route Handlers/Actions). Static page: runs at build. Best-effort,
  bounded by `maxDuration`. docs: app/api-reference/functions/after.md
- `NEXT_PUBLIC_*` values are inlined at build and frozen; `process.env[name]` lookups are not inlined.
  Read runtime-only env after `await connection()`. Non-Next config files (e.g. Prisma config) load
  `.env*` with `loadEnvConfig` from `@next/env`. `serverRuntimeConfig`/`publicRuntimeConfig` are removed.
  docs: app/guides/environment-variables.md, app/guides/upgrading/version-16.md#runtime-configuration

## 14. Tailwind v4 via the Turbopack loader

- [lab] Builds with `tailwindcss` + `@tailwindcss/turbopack` 4.3.3, the `turbopack.rules` entry, **no**
  `postcss.config.*`, and `globals.css` starting with `@import "tailwindcss";` (TSX utilities emitted).
  Tokens: `@theme {}` for static values, `@theme inline {}` for values that reference CSS variables
  (next/font). `@tailwindcss/postcss` is the webpack/Rspack path: do not add it. docs: app/getting-started/css.md

## 15. Removed or renamed in 16.x (do not write these)

Sync `cookies()/headers()/params` access; `export function middleware` in `middleware.ts` (deprecated:
still builds with a warning [lab]); `skipMiddlewareUrlNormalize`; `experimental.ppr`,
`export const experimental_ppr`; `experimental.dynamicIO`, `experimental.useCache`;
`unstable_cacheLife`, `unstable_cacheTag`; `revalidateTag(tag)` single-arg (TS2554 [lab]);
`unstable_rootParams` (use `next/root-params`); `unstable_instant`/`unstable_prefetch` (now
`instant`/`prefetch`); `unstable_retry` (now `retry`); AMP (`next/amp`, `config.amp`); `next lint` and
the `eslint` config key; `serverRuntimeConfig`/`publicRuntimeConfig`/`next/config`;
`devIndicators.appIsrStatus|buildActivity|buildActivityPosition`; `experimental.turbopack` (now
`turbopack`); `experimental.viewTransition` (16.3), `experimental.appNewScrollHandler` (16.4),
`experimental.lockDistDir` (16.5); `images.domains`; `next/legacy/image`; `<Image priority>`;
`runtime = 'edge'`; `preferredRegion`; build output `size`/`First Load JS` columns (gone [lab]). Scroll:
Next no longer overrides `scroll-behavior: smooth`; add `data-scroll-behavior="smooth"` on `<html>`.
docs: app/guides/upgrading/version-16.md, app/api-reference/file-conventions/error.md#version-history

## 16. Error message -> fix (verbatim from lab builds unless marked)

| Message (first line) | Fix |
| --- | --- |
| `Route "/x": Next.js encountered uncached or runtime data during prerendering.` | move `cookies()`/`headers()`/`params`/`searchParams`/uncached I/O into a child under `<Suspense>`, or `'use cache'` |
| ``Route "/x": Next.js encountered the unstable value `new Date()` while prerendering.`` (also `Date.now()`) | `await io()` before it inside `<Suspense>`, or `'use cache'`; client: `use(io())`; telemetry: `performance.now()` |
| ``Next.js encountered URL data `useSearchParams()` in a Client Component outside of `<Suspense>`.`` | wrap that client component in `<Suspense>` |
| ``Route "/x": `cookies()` can't be read inside `"use cache"`.`` | read outside, pass the value as an argument, or `'use cache: private'` |
| ``Route "/x": `"use cache: private"` can't be nested inside `"use cache"` ...`` | nest private only inside private |
| ``Route "/x": `cacheLife()` can only be called inside a `"use cache"` or `"use cache: private"` function.`` | add `'use cache'` to that function |
| ``Route "/x": A nested `"use cache"` with a short `expire` (under 5 minutes) is inside an outer `"use cache"` that has no `cacheLife()`.`` | add `cacheLife()` to the outer scope |
| ``When using Cache Components, all `generateStaticParams` functions must return at least one result.`` | return >= 1 param (placeholder + `notFound()`) |
| ``Route segment config "dynamic" is not compatible with `nextConfig.cacheComponents`. Please remove it.`` | delete the export (section 3) |
| `Route segment config is not allowed in Proxy file at "./src\proxy.ts".` | proxy `config` holds only `matcher` |
| ``Error: `ssr: false` is not allowed with `next/dynamic` in Server Components.`` | move `dynamic()` into a `'use client'` file |
| `Only async functions are allowed to be exported in a "use server" file.` | move consts/schemas to a plain module |
| `error TS2554: Expected 2 arguments, but got 1.` (on `revalidateTag`) | `revalidateTag(tag, 'max')` |
| `error TS2344: Type '"/x"' does not satisfy the constraint 'AppRoutes'.` | use an existing route literal in `PageProps<>` |
| `Error: updateTag can only be called from within a Server Action.` (HTTP 500) | `revalidateTag(tag, 'max')` in Route Handlers |
| `The "middleware" file convention is deprecated. Please use "proxy" instead.` | rename to `src/proxy.ts`, export `proxy` |
| `metadataBase property in metadata export is not set ...` | set `metadataBase` in root layout `metadata` |
| No error, but the route prints `○` and shows stale DB data | naked sync-driver read: add `await io()` or `'use cache'` + tag (section 5) |

Full text of the most common build error [lab]:

```
Error: Route "/a-bad": Next.js encountered uncached or runtime data during prerendering.
`fetch(...)`, `cookies()`, `headers()`, `params`, `searchParams`, or `connection()` accessed outside of `<Suspense>` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.
Ways to fix this:
  - [stream] Provide a placeholder with `<Suspense fallback={...}>` around the data access
  - [cache] For uncached data (`fetch`, database calls): cache the access with `"use cache"` (does not apply to `connection()`)
  - [block] Set `export const instant = false` to allow a blocking route
Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
```

docs: messages/blocking-prerender-dynamic.md, messages/blocking-prerender-current-time.md, messages/prerender-error.md
