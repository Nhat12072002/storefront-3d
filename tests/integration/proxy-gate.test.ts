import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import {
  getRedirectUrl,
  getRewrittenUrl,
  isRewrite,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { ALL_PERMISSIONS, can, effectivePermissions, OWNER_ROLE_ID, PRESET_ROLE_IDS } from "@/domain/access";
import { COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import { config, proxy } from "@/proxy";
import type { AccessRequirement, StaffAccess } from "@/types/access";

import { hasSeededDatabase } from "../setup/test-db";
import { createStaff, destroyStaff, startSession } from "./support/staff";

/**
 * src/proxy.ts against the real Session and staff tables: who is sent to sign in, who is sent to choose
 * a new password, who gets the not-found page with a 404, and who goes through. Every account is made
 * for this run (its email domain carries the run id).
 */

const ORIGIN = "https://sotto.test";
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Every path rule of the admin (spec 4.6), written out rather than read from admin-sections.ts, so the
 * proxy is held to the table and not to itself. Ids are placeholders: the proxy never looks them up.
 */
const PATH_RULES: ReadonlyArray<readonly [path: string, needs: AccessRequirement]> = [
  ["/admin", "staff"],
  ["/admin/orders", "orders.view"],
  ["/admin/orders/sample-id", "orders.view"],
  ["/admin/products", "products.view"],
  ["/admin/products/sample-id", "products.view"],
  ["/admin/products/new", "products.create"],
  ["/admin/categories", "categories.view"],
  ["/admin/coupons", "coupons.view"],
  ["/admin/coupons/sample-id", "coupons.view"],
  ["/admin/coupons/new", "coupons.manage"],
  ["/admin/customers", "customers.view"],
  ["/admin/customers/sample-id", "customers.view"],
  ["/admin/reviews", "reviews.view"],
  ["/admin/messages", "messages.view"],
  ["/admin/messages/sample-id", "messages.view"],
  ["/admin/newsletter", "newsletter.view"],
  ["/admin/newsletter/export", "newsletter.export"],
  ["/admin/settings", { anyOf: ["appearance.view", "seasons.view"] }],
  ["/admin/settings/appearance", "appearance.view"],
  ["/admin/settings/seasons", "seasons.view"],
  ["/admin/users", "users.view"],
  ["/admin/users/sample-id", "users.view"],
  ["/admin/users/new", "users.create"],
  ["/admin/roles", "roles.view"],
  ["/admin/roles/sample-id", "roles.view"],
  ["/admin/roles/new", "roles.manage"],
  ["/admin/audit", "audit.view"],
  // Outside every section, a near miss of one included: deny by default, Owners only.
  ["/admin/unlisted", "owner"],
  ["/admin/orders-archive", "owner"],
];

function newToken(): string {
  return randomBytes(32).toString("base64url");
}

function request(path: string, init: { token?: string; method?: string } = {}): NextRequest {
  const headers = new Headers();
  if (init.token !== undefined) headers.set("cookie", `${COOKIE_NAMES.session}=${init.token}`);
  return new NextRequest(new URL(path, ORIGIN), { method: init.method ?? "GET", headers });
}

function signInUrl(next: string): string {
  return `${ORIGIN}/account/sign-in?next=${encodeURIComponent(next)}`;
}

/** NextResponse.next() carries this header; a redirect or a rewrite does not. */
function wentThrough(response: Response): boolean {
  return response.headers.get("x-middleware-next") === "1";
}

describe("proxy matcher", () => {
  function runsOn(path: string): boolean {
    return unstable_doesMiddlewareMatch({ config, url: `${ORIGIN}${path}` });
  }

  it("runs on the gated pages and the pages that show a signed-in customer's data", () => {
    const paths = ["/account", "/account/orders/SOT-7K4P2Q", "/admin", "/admin/orders", "/cart", "/wishlist"];
    for (const path of [...paths, "/contact", "/checkout", "/checkout/success?order=SOT-7K4P2Q"]) {
      expect(runsOn(path), path).toBe(true);
    }
  });

  it("stays off the rest of the store", () => {
    for (const path of ["/", "/shop", "/products/sotto-one", "/track-order", "/about", "/api/search?q=one"]) {
      expect(runsOn(path), path).toBe(false);
    }
  });

  // The admin's route handlers under /api answer their own 404 (authorizeRequest), so the proxy's
  // session read is not spent on them.
  it("stays off the admin's API", () => {
    for (const path of ["/api/admin/upload", "/api/admin/products/sample-id/pictures"]) {
      expect(runsOn(path), path).toBe(false);
    }
  });
});

describe.skipIf(!hasSeededDatabase)("proxy gate", () => {
  const run = randomBytes(4).toString("hex");
  const domain = `proxy-${run}.test`;
  const tokens = { owner: "", customer: "", expired: "", unknown: newToken() };

  beforeAll(async () => {
    const owner = await createStaff(OWNER_ROLE_ID);
    tokens.owner = await startSession(owner.id);
    tokens.expired = await startSession(owner.id, new Date(Date.now() - DAY_MS));
    const customer = await db.user.create({
      data: { email: `customer@${domain}`, passwordHash: "not-a-real-hash", firstName: "customer", lastName: `proxy-${run}` },
      select: { id: true },
    });
    tokens.customer = await startSession(customer.id);
  });

  afterAll(async () => {
    // Sessions and memberships go with their users.
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
  });

  it("sends a visitor without a session cookie to sign in, keeping the path and query", async () => {
    const response = await proxy(request("/admin/orders?status=PAID"));
    expect(getRedirectUrl(response)).toBe(signInUrl("/admin/orders?status=PAID"));
  });

  it("lets the public account pages through without a cookie", async () => {
    expect(wentThrough(await proxy(request("/account/sign-in")))).toBe(true);
    expect(wentThrough(await proxy(request("/account/sign-up/")))).toBe(true);
  });

  it("lets Server Actions through, so they answer for themselves", async () => {
    expect(wentThrough(await proxy(request("/admin/orders", { method: "POST" })))).toBe(true);
  });

  it("lets an Owner into the admin", async () => {
    expect(wentThrough(await proxy(request("/admin", { token: tokens.owner })))).toBe(true);
    expect(wentThrough(await proxy(request("/admin/products/new", { token: tokens.owner })))).toBe(true);
  });

  // A browser shows a stored document again on Back without asking the server, so after signing out
  // on a shared computer it would bring the account back. Pages behind a session are never stored.
  it("keeps the pages behind a session out of every cache", async () => {
    const throughs = [
      await proxy(request("/account", { token: tokens.customer })),
      await proxy(request("/account/orders/SOT-7K4P2Q", { token: tokens.customer })),
      await proxy(request("/admin/customers", { token: tokens.owner })),
    ];
    for (const response of throughs) {
      expect(wentThrough(response)).toBe(true);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
  });

  // Open to guests, so never gated, but a signed-in customer's lists, addresses, orders, name and
  // email show there.
  it("keeps a signed-in customer's cart, wishlist, contact form and checkout out of every cache", async () => {
    const lookup = vi.spyOn(db.session, "findUnique");
    try {
      for (const path of ["/cart", "/wishlist/", "/contact", "/contact?topic=order&order=SOT-7K4P2Q", "/checkout"]) {
        const signedIn = await proxy(request(path, { token: tokens.customer }));
        expect(wentThrough(signedIn), path).toBe(true);
        expect(signedIn.headers.get("cache-control"), path).toBe("private, no-store");

        const guest = await proxy(request(path));
        expect(wentThrough(guest), path).toBe(true);
        expect(guest.headers.get("cache-control"), path).toBeNull();
      }
      expect(lookup).not.toHaveBeenCalled();
    } finally {
      lookup.mockRestore();
    }
  });

  // A guest's order opens by its confirmation cookie, with a name, an email and an address.
  it("keeps the order confirmation out of every cache, signed in or not, without gating it", async () => {
    for (const init of [{ token: tokens.customer }, {}]) {
      const response = await proxy(request("/checkout/success?order=SOT-7K4P2Q", init));
      expect(wentThrough(response)).toBe(true);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
  });

  // Next copies these headers into the request too, where a hard reload's `no-cache` is what skips the
  // server caches in development; development sends no-store on every page anyway.
  it("sets no cache header in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    try {
      const response = await proxy(request("/account", { token: tokens.customer }));
      expect(wentThrough(response)).toBe(true);
      expect(response.headers.get("cache-control")).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("leaves the caching of public account pages and Server Actions to the page", async () => {
    for (const response of [
      await proxy(request("/account/sign-in")),
      await proxy(request("/account/forgot-password", { token: tokens.customer })),
      await proxy(request("/account/orders", { token: tokens.customer, method: "POST" })),
      await proxy(request("/checkout", { token: tokens.customer, method: "POST" })),
    ]) {
      expect(wentThrough(response)).toBe(true);
      expect(response.headers.get("cache-control")).toBeNull();
    }
  });

  it("answers a signed-in customer with the not-found page and a 404 status", async () => {
    for (const path of ["/admin", "/admin/", "/admin/orders/some-order"]) {
      const response = await proxy(request(path, { token: tokens.customer }));
      expect(response.status).toBe(404);
      expect(isRewrite(response)).toBe(true);
      // An underscore folder is private in the app directory, so nothing serves this path but the 404.
      expect(getRewrittenUrl(response)).toBe(`${ORIGIN}/_proxy/not-found`);
    }
  });

  // Next.js runs Proxy for an escaped path and then serves the page of the decoded one.
  it("judges an escaped admin path as the page it opens", async () => {
    for (const path of ["/%61dmin", "/%61dmin/users", "/admin/%75sers/new"]) {
      const response = await proxy(request(path, { token: tokens.customer }));
      expect(response.status, path).toBe(404);
      expect(getRewrittenUrl(response), path).toBe(`${ORIGIN}/_proxy/not-found`);
    }
    expect(wentThrough(await proxy(request("/%61dmin/users", { token: tokens.owner })))).toBe(true);
  });

  it("answers a path that does not decode with the not-found page", async () => {
    for (const token of [tokens.owner, tokens.customer]) {
      const response = await proxy(request("/admin/%E0%A4%A", { token }));
      expect(response.status).toBe(404);
      expect(getRewrittenUrl(response)).toBe(`${ORIGIN}/_proxy/not-found`);
    }
  });

  it("sends an expired, unknown or malformed session to sign in on admin pages", async () => {
    for (const token of [tokens.expired, tokens.unknown, "not-a-token"]) {
      const response = await proxy(request("/admin/customers", { token }));
      expect(getRedirectUrl(response)).toBe(signInUrl("/admin/customers"));
    }
  });

  it("does not look the session up outside the admin", async () => {
    const lookup = vi.spyOn(db.session, "findUnique");
    try {
      expect(wentThrough(await proxy(request("/account/orders", { token: tokens.customer })))).toBe(true);
      expect(lookup).not.toHaveBeenCalled();
    } finally {
      lookup.mockRestore();
    }
  });

  it("steps aside when the database cannot be asked, leaving the page to answer", async () => {
    const lookup = vi.spyOn(db.session, "findUnique").mockRejectedValueOnce(new Error("database is locked"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(wentThrough(await proxy(request("/admin", { token: tokens.customer })))).toBe(true);
      expect(logged).toHaveBeenCalledOnce();
    } finally {
      lookup.mockRestore();
      logged.mockRestore();
    }
  });

  // A disabled account is signed out everywhere at once: the same answer as a dead session, so the
  // sign-in page (which agrees) does not send the visitor back.
  it("sends a disabled account to sign in, Owner or not", async () => {
    const disabled = await createStaff(OWNER_ROLE_ID, { disabled: true });
    const token = await startSession(disabled.id);
    for (const path of ["/admin", "/admin/orders"]) {
      expect(getRedirectUrl(await proxy(request(path, { token })))).toBe(signInUrl(path));
    }
  });

  it("sends staff whose password was set for them to choose a new one, whatever the path", async () => {
    const support = await createStaff("role-support", { mustChangePassword: true });
    const token = await startSession(support.id);
    // The overview, a path the role opens and one it does not: the password comes first.
    for (const path of ["/admin", "/admin/orders", "/admin/users", "/admin/unlisted"]) {
      expect(getRedirectUrl(await proxy(request(path, { token }))), path).toBe(`${ORIGIN}/account/settings?password=required`);
    }
  });
});

/**
 * Every preset against every path rule: a role reaches exactly the paths its keys open, and gets a
 * real 404 everywhere else. The keys are the role's as stored in the test database.
 */
describe.skipIf(!hasSeededDatabase)("proxy gate per role", () => {
  const presets: Array<{ name: string; access: StaffAccess; token: string }> = [];

  beforeAll(async () => {
    const roles = await db.staffRole.findMany({
      where: { id: { in: [...PRESET_ROLE_IDS] } },
      select: { id: true, name: true, permissions: true },
    });
    expect(roles.map((role) => role.id).sort()).toEqual([...PRESET_ROLE_IDS].sort());
    for (const role of roles) {
      const member = await createStaff(role.id);
      presets.push({
        name: role.name,
        access: {
          roleId: role.id,
          roleName: role.name,
          isOwner: role.id === OWNER_ROLE_ID,
          permissions: effectivePermissions(role.id, role.permissions),
          mustChangePassword: false,
        },
        token: await startSession(member.id),
      });
    }
  });

  afterAll(async () => {
    await destroyStaff();
  });

  it("lets each preset open exactly the paths its keys allow", async () => {
    const wrong: string[] = [];
    for (const preset of presets) {
      for (const [path, needs] of PATH_RULES) {
        const response = await proxy(request(path, { token: preset.token }));
        const expected = can(preset.access, needs) ? "through" : "404";
        const actual = wentThrough(response) ? "through" : response.status === 404 && isRewrite(response) ? "404" : "other";
        if (actual !== expected) wrong.push(`${preset.name} ${path}: ${actual}, expected ${expected}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  // The same rules for the paths written with escapes: the first letter of the last segment (the
  // "a" of /admin itself, the "n" of new) as %XX, which Next.js decodes before it picks the page.
  it("holds every path rule when the path is written with escapes", async () => {
    const escaped = (path: string) =>
      path.replace(/\/(\w)([^/]*)$/, (_match, letter: string, rest: string) => `/%${letter.charCodeAt(0).toString(16)}${rest}`);
    expect(escaped("/admin/products/new")).toBe("/admin/products/%6eew");
    expect(escaped("/admin")).toBe("/%61dmin");
    const wrong: string[] = [];
    for (const preset of presets) {
      for (const [path, needs] of PATH_RULES) {
        const response = await proxy(request(escaped(path), { token: preset.token }));
        const expected = can(preset.access, needs) ? "through" : "404";
        const actual = wentThrough(response) ? "through" : response.status === 404 && isRewrite(response) ? "404" : "other";
        if (actual !== expected) wrong.push(`${preset.name} ${escaped(path)}: ${actual}, expected ${expected}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("keeps a path outside every section for Owners, even from an Admin holding every key", async () => {
    const admin = presets.find((preset) => preset.access.roleId === "role-admin");
    const owner = presets.find((preset) => preset.access.isOwner);
    expect(admin?.access.permissions).toEqual(ALL_PERMISSIONS);
    for (const path of ["/admin/unlisted", "/admin/staff", "/admin/orders-archive/2024"]) {
      expect((await proxy(request(path, { token: admin?.token }))).status, path).toBe(404);
      expect(wentThrough(await proxy(request(path, { token: owner?.token }))), path).toBe(true);
    }
  });
});
