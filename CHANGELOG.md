# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.5.0] - Unreleased

Bolder 3D. The home page turns the Okuri TT-1 once round as you scroll and takes
the Calder Drift apart, product pages turn all the way round, and every live 3D
view starts without freezing the page.

### Added

- Home: One turn, a new section after Best sellers. Scrolling turns the Okuri
  TT-1 once round. It stops at the platter, the arm, the plinth, the drive and
  the output, each with figures from its spec sheet. The finish, the price and
  Add to cart stay in view all the way. A ruler or the keyboard turns it stop by
  stop, the platter spins at 33⅓ or 45 rpm when asked, and "Skip the turn" goes
  straight to the next section. With reduced motion, or without scripts, the
  turn rests as a sheet of its four views; without 3D, it turns through its
  stills.
- Home: Anatomy, in place of the Detail section. The Calder Drift comes apart as
  it scrolls past, drawn as a parts drawing: a numbered dot on each part and a
  parts list with its material or spec. Product pages of over-ear headphones
  have the same section, "{name}, taken apart."
- Product pages: the 3D view turns all the way round instead of stopping at
  150°. It settles on the nearest 45° when let go. Chips glide to the front,
  three-quarter, side, back and top views, "Turn once" makes one slow
  revolution, and a Parts list turns it to face any part, taking it apart first
  for a part inside. A ruler under the view shows the angle. On the keyboard,
  Shift with an arrow turns 45°, Page Up and Page Down turn 90°, and End shows
  the back.
- Product pages: the 3D view opens from a "Turn in 3D" button on the main
  picture or from a sideways drag on it, and its thumbnail reads "360°".
- The products of a collection turn a quarter, one after another, when you
  point at the collection or tab to it.
- Pause motion on the home hero now holds for the rest of the visit: the
  platter does not start on its own and the 3D view skips its opening swing.
- Stills for the new views: the TT-1 from three more sides and every over-ear
  product taken apart, with where each part sits
  (`npm run assets:render -- --kind turn,anatomy`).

### Changed

- Live 3D views start much faster and without freezing the page. Textures are
  made in the background, models are built ahead in short steps, every shader
  is ready before the first frame, and only one view starts at a time.
- At most two live 3D views run at once across the store. A view you can see
  takes the place of one you cannot, and a view that is still draws nothing.
- The home sections are numbered in their new order: One turn is 03,
  Collections 04, Anatomy 05 and Featured 06.

### Fixed

- The best sellers on the home page no longer push the page down after it
  loads, so a link to a later section lands on it.
- Labels and figures in a mono typeface no longer rewrap when the typeface
  arrives, which made the home page jump on phones.

## [0.4.0] - 2026-12-15

Staff accounts with roles. The admin opens to staff by permission, each role
sees only its own areas, and every change to accounts and roles is kept in an
audit log. The database migration makes every 0.3 administrator an Owner.

### Added

- Admin: Users, at `/admin/users`. Every account, customers and staff, with
  search and filters by role, status and last sign-in. An account can be
  created with a role and a password, generated and shown once or typed; and
  from its sheet its role can change, its sign-in can be disabled and enabled,
  its password reset, its sessions ended on every device, and an account
  without a staff role deleted.
- Admin: Roles, at `/admin/roles`. 42 permissions in 14 areas, and seven preset
  roles: Owner, Admin, Manager, Catalog editor, Warehouse, Support and Viewer.
  Roles can be created, duplicated, compared, edited and deleted. The editor
  sets one level per area (None, View, Edit or Full) in Basic, or each
  permission on its own in Detailed. A role's sheet lists its members, who can
  be added and removed there, and "New role" on the new-account form opens the
  editor and comes back with the new role chosen.
- Admin: the audit log, at `/admin/audit`. Every change to accounts, roles and
  passwords, refused attempts and subscriber exports, with who acted, when and
  from which address, filtered by action, outcome, target and dates.
- The overview shows the signed-in staff member what their role holds.
- A staff member whose password someone else set chooses their own before the
  admin opens. A customer in that case sees a notice in the account settings.
- `npm run db:seed:staff` adds one test account per preset role to a database
  that is kept, production included, and puts back a preset role that is
  missing. `npm run db:grant-owner` makes an account an Owner again, and can set
  its password, when no Owner can sign in.
- The seed creates one test account per preset role when `SEED_STAFF_PASSWORD`,
  or `SEED_STAFF_<ROLE>_PASSWORD` for one role, is set.

### Changed

- The admin is for staff by permission instead of for administrators only. Each
  role sees only its sections, panels, counts, links and controls, and an admin
  page it may not open answers 404, as it does for a customer. The not-found
  page tells staff that their role may not open it.
- An action the role lost since the page loaded is refused with words that name
  the role and what it cannot do, and the page drops the control.
- The customer list leaves staff accounts out. A staff account opens in Users.
- The Admin link in the store header shows for every staff member.
- An appearance preview needs the right to edit the appearance, and shows only
  the draft of the staff member who made it.
- The seed keeps the audit trail. It refuses a database that is not local where
  staff have used the admin, unless `SEED_WIPE_STAFF=1` is set as well as
  `SEED_FORCE=1`.
- Changing your password in the account settings counts as a sign-in: the last
  sign-in shown in the account and in the admin moves to it.

### Security

- Every admin page, action, service and route handler checks the permission it
  needs. A test runs each of them signed out, as a customer, as staff that hold
  every permission but the one it needs, and as disabled staff.
- Nobody can give a permission they do not hold, act on their own account from
  the admin, or act on an account or a role that is not strictly below their
  own. Only Owners act on Owners and Admins, and the last active Owner cannot be
  removed.
- Changes that raise someone's access, set a password, enable or delete an
  account, or disable an Owner ask for the actor's own password, at most ten
  times in 15 minutes.
- A disabled account gets the same sign-in error as a wrong password. Disabling
  it ends its sessions and withdraws its password reset links at once. Enabling
  it again does the same, so nothing left from before signs it in.
- A password reset or a disable from the admin stands when it lands while the
  account's holder signs in, changes their password or signs out their other
  devices. The sign-in fails as for a wrong password, and the other two say the
  password was changed elsewhere and ask to sign in again, with no session.
- Changing a password also withdraws the account's password reset links.
- A staff member can make at most 30 access changes in 15 minutes and 10
  subscriber exports an hour, and every export is recorded.
- The database refuses to change or delete an audit row.
- On a database that is not local, the seed refuses the public demo passwords,
  and `npm run db:seed:staff -- --remote` refuses them and a password shared by
  two test accounts.

### Upgrading

- The migration `20261211215215_staff_access` adds three tables and two `User`
  columns, inserts the preset roles and makes every account with
  `User.role = 'ADMIN'` an Owner. It only adds, so 0.3.2 runs on a migrated
  database. Run `npm run db:deploy` before deploying 0.4.0, then
  `npm run db:seed:staff -- --remote` for test accounts, with a password of its
  own for each role. `docs/DATABASES.md`,
  "Upgrading to 0.4.0", has the order, the checks and the rollback.
- `User.role` now only mirrors "active Owner", so a rollback to 0.3.2 gives the
  admin to nobody else. Nothing authorizes on it: admin code uses
  `requirePermission`, `authorize` and `authorizeRequest`
  (`docs/CONVENTIONS.md`, section 6).

## [0.3.2] - 2026-12-12

Fixes for the first production deployment, on Vercel with PostgreSQL.

### Fixed

- The home page no longer fails to hydrate (React error #418) after its static
  shell is regenerated, which happens after an order or an admin change. The
  seasonal effect is drawn right after hydration, so the server's HTML no longer
  depends on the path it was rendered for.
- A search with a control character, such as `?q=%00`, no longer breaks the
  search, shop, category and collection pages or makes the suggestions API
  answer 500 on PostgreSQL. Control characters now separate words like spaces,
  in the store's search and in the search box of the admin lists.
- Links to the store show a picture when they are shared. The home page pointed
  at an editorial card that is not in the repository and answered 404, and the
  shop, category, collection, FAQ, contact, order tracking and policy pages had
  no picture. They now fall back to the flagship's product card. The home page
  states its site name, locale and type again, and the listing pages their URL.

### Security

- After someone signs out on a shared computer, Back in that tab no longer
  shows their account pages, their checkout or their order confirmation, and
  the other tabs of the browser that showed their account reload. The account
  and admin pages, and the cart, wishlist, contact form and checkout of a
  signed-in customer, are sent with `Cache-Control: private, no-store`, and so
  is every order confirmation. A page the browser restores from its
  back/forward cache is reloaded once someone has been signed in on it.
  Signing out replaces the page in the browser history and also forgets the
  order the browser placed last and where the cart was estimated to. Other
  store pages that the browser stored while someone was signed in can still
  show their first name, cart and wishlist on Back.
- The order confirmation cookie opens only a guest's order. An account's order
  needs its session, so the confirmation page no longer shows it once the
  account is signed out, on this browser or from another device. The page
  offers to sign in instead.

## [0.3.1] - 2026-12-11

Fixes for the development server.

### Fixed

- A running `npm run dev` now picks up a regenerated Prisma client. After
  `prisma generate` (a pull with a new migration), product pages, the home hero
  and Settings no longer fail with "Unknown field" or a missing model until the
  server restarts.
- The development server no longer logs an error for the admin navigation counts
  on every admin page.
- Attributes that browser extensions add to the page body no longer raise
  hydration warnings in development.

## [0.3.0] - 2026-12-11

PostgreSQL next to SQLite, rate limits shared by every server instance, pictures
rendered in the admin, the store's appearance in Settings and seasonal effects
for seven holidays, plus fixes for the races the PostgreSQL port turned up.

### Added

- Admin: Settings, Appearance. The store's colours, type, shape, spacing, motion
  and live 3D light can be set from six templates down to single tokens. An
  unsaved look can be previewed on the store, seen only by the administrator. A
  save is refused while a colour pair is below WCAG AA, the last 20 saves can be
  restored, and an appearance can be exported and imported as a JSON file.
- An appearance can reduce motion for every visitor, whatever their own settings.
- Seasonal effects for seven holidays: Tết Nguyên Đán and Tết Trung Thu on the
  Vietnamese lunar calendar, Christmas, New Year, Valentine's Day, Halloween and
  Black Friday. Each season has an effect drawn over the page, a ribbon in the
  announcement bar and an optional accent kept at AA. It also has a yearly window
  and the pages it shows on. The admin sets them in Settings, Seasonal effects,
  with a timeline, a date check and a preview on the store. Visitors can switch
  the effects off.
- PostgreSQL next to SQLite: the scheme of `DATABASE_URL` picks the database. The
  PostgreSQL schema and migrations are generated from the SQLite schema
  (`npm run db:schema:postgres`), and every test suite runs on both
  (`TEST_DATABASE_URL`). `docs/DATABASES.md` covers setup, tests and migrations.
- Rate limits shared by every server instance and kept across restarts, stored in
  the database (`RATE_LIMIT_STORE`).
- Admin: a product's pictures are rendered on its sheet, every colourway and view
  plus the social card, saved as one set and served from `/media/products/`.
- Admin: a product's 3D family and shape can be chosen and changed after it is
  created.
- Stripe: a full refund made in the Stripe dashboard, or one the database could not
  record at the time, is recorded from the `charge.refunded` webhook.
- `npm run dev:fresh` starts the development server on a clean cache.

### Changed

- Per-address rate limits read `X-Forwarded-For` from the right, past the entries
  of the proxies `TRUSTED_PROXY_HOPS` counts, instead of trusting its first entry.
  `X-Real-IP` is read only when `CLIENT_IP_HEADER` names it.
- `npm run dev` clears the development cache when it was built on another branch.
- Admin searches match in any case, and daily revenue is summed the same way, on
  both databases.
- The live 3D stage takes its light and contact shadow from the appearance, so a
  product stays well lit on a dark or a white page. Rendered stills keep the
  reference light, so product pictures look the same under every template.
- The admin keeps the shipped design whatever the store's appearance.

### Fixed

- Admin pages answer a signed-in customer with a real 404 and the not-found title,
  instead of HTTP 200 with the admin title.
- On screens from 1024 to 1279 px wide, the home hero's picture and its callouts
  no longer run into the headline.
- Two "add to cart" clicks of the same item at the same moment both count.
- A late payment's refund is no longer undone when Stripe delivers the payment
  twice at once.
- An order keeps the picture its product has when the order is written, so a
  pictures save at the same moment cannot leave it pointing at a deleted file.
- Two category moves at the same moment can no longer file each category under the
  other.
- On PostgreSQL, where transactions run side by side: a once-per-customer coupon
  can no longer be used twice, a rating no longer misses a review, an address book
  keeps one default, checkouts holding the same items no longer deadlock, a coupon
  an order has just used is no longer deleted, a sign-in sent twice no longer fails
  on the wishlist merge, and the rate-limit sweep keeps rows a hit has just
  renewed.

## [0.2.0] - 2026-12-10

The storefront, the customer account, the help pages, live 3D and the admin.
Every product family is modelled, so every product has its photography.

### Added

- Home page: a live 3D hero that fades in over the hero still on capable devices,
  best sellers, collection line-ups, a craft detail section and the category index.
- Shop, category and collection listings with filter chips, sorting and pagination,
  and a search page with a start sheet.
- Product page: the gallery of rendered stills, a live 3D viewer (orbit, explode,
  colourways, keyboard controls), the buying column, specifications, measurements,
  reviews and related products.
- Cart page and drawer with coupons, a single-page checkout with live shipping and
  tax quotes, demo or Stripe payment, the confirmation page and order tracking.
- Wishlist page for guests and signed-in customers.
- Customer account: sign in, sign up, forgotten and reset password, the overview,
  order history and order pages with cancellation, the address book and settings
  (profile, password and signed-in devices).
- Help and content: order tracking, the contact form, questions and answers, the
  store policies, the studio page, and the sitemap and robots rules.
- 3D models for seven more families: bookshelf speakers, soundbar, portable speakers,
  turntables, amplifiers, headphone stands and the carry case, with shared geometry
  builders, and 126 new images (110 cut-outs and 16 Open Graph cards).
- Admin at `/admin`, for administrators only: a dashboard (sales against the
  previous period, daily revenue, best sellers, work waiting and recent orders);
  orders with search, filters, every step from packing to delivery, cancellations,
  refunds, returns and internal notes; products with variants, prices, stock and
  publishing; categories; coupons; customers with sign-out from every device;
  review moderation with undo; the contact inbox; and the newsletter list with a
  CSV export.
- An Admin link in the store header and the phone menu for administrators.
- End-to-end tests in Chrome for the shopper's main paths, phones and the admin.

### Changed

- Each route group layout renders the page's one `<main>` landmark; pages no longer
  render their own.
- Every form shares one email rule and one summary message, and a redirect after
  sign-in, sign-up, password reset or a confirmed order replaces the form's page in
  the browser history.
- Every cookie lifetime is kept in one table that the privacy policy reads.
- On narrow cards the index and badge sit under the product picture.

### Fixed

- The contact shadow fades out before the edge of its plane, so cut-outs no longer
  show a straight cut; the headphone and earbud images are rendered again.
- A live view no longer freezes the page while its shaders compile, and a canvas
  that closes is no longer reported as a lost WebGL context.
- Stretched procedural textures (brushed metal, wood grain) tile without seams.
- The best-seller flag and the best-seller rail break ties the same way.
- Measurement labels wrap only between whole figures, and figure labels read
  correctly in screen readers.
- A link to a question on the questions page opens its answer.
- The search overlay and the mobile menu stay open when they are opened right after
  the page loads.
- A cart drawer or dialog left open on a page you leave no longer blocks the next
  page, such as the checkout.
- A refund or void sent to Stripe is recorded on the order, with a timeline line,
  even when a change made at the same moment refuses the order's own update.
- Smaller fixes to the checkout's first shipping quote, the calibration camera, an
  image's alt text and a date-dependent test.

## [0.1.0] - 2026-12-09

The foundation: data, domain rules, services, the design system and the product
render pipeline. No storefront pages yet.

### Added

- Project setup: Next.js 16 App Router with Cache Components, strict TypeScript,
  Tailwind CSS v4, Vitest and Playwright.
- Database: Prisma 7 schema and initial migration, connected through the libSQL adapter.
- Domain rules: money, pricing, tax, shipping, coupons, inventory, catalogue rules
  and the order state machine, with unit tests.
- Platform services: password hashing, signed sessions, safe redirects, rate limiting,
  and console and Resend email providers.
- Seed data: a 26-product catalogue with brands, categories, collections and colours,
  plus customers, reviews, orders, coupons and shipping methods.
- Catalogue services: cached catalogue, listing and search queries, reviews,
  newsletter sign-up, the contact form, and health and search-suggestion endpoints.
- Commerce services: cart and wishlist with guest merge, demo and Stripe payment
  providers, order placement, the Stripe webhook, and order tracking and cancellation.
- Design system: tokens, typography, UI and motion primitives, client stores and a
  playground at `/dev/design`.
- 3D pipeline: a managed canvas, a studio stage, procedural materials and models,
  a headless render route and script, rendered product images and Open Graph cards.
- Documentation: the README, code conventions, Next.js 16 notes and the catalogue plan.

[Unreleased]: https://github.com/Nhat12072002/storefront-3d/compare/v0.4.0...HEAD
[0.5.0]: https://github.com/Nhat12072002/storefront-3d/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Nhat12072002/storefront-3d/compare/v0.3.2...v0.4.0
[0.3.2]: https://github.com/Nhat12072002/storefront-3d/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/Nhat12072002/storefront-3d/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/Nhat12072002/storefront-3d/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Nhat12072002/storefront-3d/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Nhat12072002/storefront-3d/releases/tag/v0.1.0
