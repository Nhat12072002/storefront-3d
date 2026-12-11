import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import {
  getRedirectUrl,
  getRewrittenUrl,
  isRewrite,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { Role } from "@/generated/prisma/enums";
import { hashToken } from "@/lib/auth/tokens";
import { COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import { config, proxy } from "@/proxy";

import { hasSeededDatabase } from "../setup/test-db";

/**
 * src/proxy.ts against the real Session table: who is sent to sign in, who gets the not-found page with
 * a 404, and who goes through. Every account is made for this run (its email domain carries the run id).
 */

const ORIGIN = "https://sotto.test";
const DAY_MS = 24 * 60 * 60 * 1000;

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
});

describe.skipIf(!hasSeededDatabase)("proxy gate", () => {
  const run = randomBytes(4).toString("hex");
  const domain = `proxy-${run}.test`;
  const tokens = { admin: newToken(), customer: newToken(), expired: newToken(), unknown: newToken() };

  async function createUserWithSession(label: string, role: Role, token: string, expiresAt: Date) {
    await db.user.create({
      data: {
        email: `${label}@${domain}`,
        passwordHash: "not-a-real-hash",
        firstName: label,
        lastName: `proxy-${run}`,
        role,
        sessions: { create: { tokenHash: hashToken(token), expiresAt, lastSeenAt: new Date() } },
      },
    });
  }

  beforeAll(async () => {
    const tomorrow = new Date(Date.now() + DAY_MS);
    await createUserWithSession("admin", Role.ADMIN, tokens.admin, tomorrow);
    await createUserWithSession("customer", Role.CUSTOMER, tokens.customer, tomorrow);
    await createUserWithSession("lapsed", Role.ADMIN, tokens.expired, new Date(Date.now() - DAY_MS));
  });

  afterAll(async () => {
    // Sessions go with their users.
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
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

  it("lets an administrator into the admin", async () => {
    expect(wentThrough(await proxy(request("/admin", { token: tokens.admin })))).toBe(true);
    expect(wentThrough(await proxy(request("/admin/products/new", { token: tokens.admin })))).toBe(true);
  });

  // A browser shows a stored document again on Back without asking the server, so after signing out
  // on a shared computer it would bring the account back. Pages behind a session are never stored.
  it("keeps the pages behind a session out of every cache", async () => {
    const throughs = [
      await proxy(request("/account", { token: tokens.customer })),
      await proxy(request("/account/orders/SOT-7K4P2Q", { token: tokens.customer })),
      await proxy(request("/admin/customers", { token: tokens.admin })),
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
});
