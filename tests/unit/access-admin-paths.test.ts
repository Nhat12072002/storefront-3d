import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  ADMIN_SECTIONS,
  adminPathRequirement,
  decideAdminRequest,
  isAdminPath,
  requestPathOf,
  visibleAdminSections,
  type AdminSectionKey,
} from "@/components/admin/shell/admin-sections";
import { effectivePermissions, OWNER_ROLE_ID } from "@/domain/access/permissions";
import { PRESET_ROLES } from "@/domain/access/presets";
import type { AccessRequirement, StaffAccess } from "@/types/access";

/**
 * The admin's path rules (src/components/admin/shell/admin-sections.ts), which the proxy enforces and
 * the navigation follows. Every page and route handler under /admin must have a row in EXPECTED: a new
 * page outside every rule would be Owner-only by default, and a page with the wrong rule would answer
 * 404 to those who should open it, or let others reach its guard. When you add a page, add its row.
 */

const ADMIN_APP_DIR = path.resolve("src/app/(admin)");
const SAMPLE_ID = "sample-id";

/** What each admin page or route needs, by its URL with every [param] replaced by SAMPLE_ID. */
const EXPECTED: Readonly<Record<string, AccessRequirement>> = {
  "/admin": "staff",
  "/admin/orders": "orders.view",
  [`/admin/orders/${SAMPLE_ID}`]: "orders.view",
  "/admin/products": "products.view",
  "/admin/products/new": "products.create",
  [`/admin/products/${SAMPLE_ID}`]: "products.view",
  "/admin/categories": "categories.view",
  "/admin/coupons": "coupons.view",
  "/admin/coupons/new": "coupons.manage",
  [`/admin/coupons/${SAMPLE_ID}`]: "coupons.view",
  "/admin/customers": "customers.view",
  [`/admin/customers/${SAMPLE_ID}`]: "customers.view",
  "/admin/reviews": "reviews.view",
  "/admin/messages": "messages.view",
  [`/admin/messages/${SAMPLE_ID}`]: "messages.view",
  "/admin/newsletter": "newsletter.view",
  "/admin/newsletter/export": "newsletter.export",
  "/admin/settings": { anyOf: ["appearance.view", "seasons.view"] },
  "/admin/settings/appearance": "appearance.view",
  "/admin/settings/seasons": "seasons.view",
  // The staff pages: checked here already, and by the walk once their files exist.
  "/admin/users": "users.view",
  "/admin/users/new": "users.create",
  [`/admin/users/${SAMPLE_ID}`]: "users.view",
  "/admin/roles": "roles.view",
  "/admin/roles/new": "roles.manage",
  [`/admin/roles/${SAMPLE_ID}`]: "roles.view",
  "/admin/audit": "audit.view",
};

const ROUTE_FILES: ReadonlySet<string> = new Set(["page.tsx", "route.ts"]);
const DYNAMIC_SEGMENT = /^\[.+\]$/;
/** Folders that are not part of the URL: route groups "(name)" and parallel-route slots "@name". */
const UNADDRESSED_SEGMENT = /^(\(.+\)|@.+)$/;

/** Every page.tsx and route.ts below `dir`, as paths relative to the (admin) group. */
function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return ROUTE_FILES.has(entry.name) ? [path.relative(ADMIN_APP_DIR, full)] : [];
  });
}

/** "admin/orders/[orderId]/page.tsx" → "/admin/orders/sample-id". */
function sampleUrl(file: string): string {
  const segments = file.split(path.sep).slice(0, -1);
  const addressed = segments.filter((segment) => !UNADDRESSED_SEGMENT.test(segment));
  return `/${addressed.map((segment) => (DYNAMIC_SEGMENT.test(segment) ? SAMPLE_ID : segment)).join("/")}`;
}

function presetAccess(roleId: string, overrides: Partial<StaffAccess> = {}): StaffAccess {
  const preset = PRESET_ROLES.find((role) => role.id === roleId);
  if (!preset) throw new Error(`No preset role ${roleId}`);
  return {
    roleId,
    roleName: preset.name,
    isOwner: roleId === OWNER_ROLE_ID,
    permissions: effectivePermissions(roleId, preset.permissions),
    mustChangePassword: false,
    ...overrides,
  };
}

describe("admin path rules", () => {
  const urls = routeFiles(ADMIN_APP_DIR).map(sampleUrl).sort();

  it("finds the admin's pages and routes", () => {
    expect(urls).toContain("/admin");
    expect(urls).toContain("/admin/newsletter/export");
    expect(urls).toContain(`/admin/orders/${SAMPLE_ID}`);
  });

  it("gives every admin page and route a row of its own, and its rule", () => {
    const unlisted = urls.filter((url) => !Object.hasOwn(EXPECTED, url));
    expect(unlisted, "add these to EXPECTED").toEqual([]);
    for (const url of urls) {
      const requirement = adminPathRequirement(url);
      expect(requirement, `${url} is Owner-only by default: give it a rule`).not.toBe("owner");
      expect(requirement, url).toEqual(EXPECTED[url]);
    }
  });

  it("answers every row of the table, the pages still to come included", () => {
    for (const [url, requirement] of Object.entries(EXPECTED)) {
      expect(adminPathRequirement(url), url).toEqual(requirement);
      expect(adminPathRequirement(`${url}/`), `${url}/`).toEqual(requirement);
    }
  });

  it("reads new as a page of its own, never as an id", () => {
    expect(adminPathRequirement("/admin/products/new")).toBe("products.create");
    expect(adminPathRequirement("/admin/products/new/")).toBe("products.create");
    expect(adminPathRequirement("/admin/products/newer")).toBe("products.view");
    expect(adminPathRequirement("/admin/users/new")).toBe("users.create");
    expect(adminPathRequirement("/admin/roles/new")).toBe("roles.manage");
    expect(adminPathRequirement(`/admin/roles/${SAMPLE_ID}`)).toBe("roles.view");
  });

  it("keeps every path outside a section for Owners", () => {
    for (const url of ["/admin/unlisted", "/admin/staff/x", "/admin/orders-archive", "/admin/userss", "/administrator"]) {
      expect(adminPathRequirement(url), url).toBe("owner");
    }
  });

  it("numbers the sections in navigation order and opens each one with its own rule", () => {
    expect(ADMIN_SECTIONS.map((section) => `${section.number} ${section.key}`)).toEqual([
      "01 overview",
      "02 orders",
      "03 products",
      "04 categories",
      "05 coupons",
      "06 customers",
      "07 reviews",
      "08 messages",
      "09 newsletter",
      "10 settings",
      "11 users",
      "12 roles",
      "13 audit",
    ]);
    for (const section of ADMIN_SECTIONS) {
      expect(adminPathRequirement(section.href), section.href).toEqual(section.access);
      expect(EXPECTED[section.href], section.href).toEqual(section.access);
    }
  });
});

describe("decideAdminRequest", () => {
  it("answers not found without staff access", () => {
    expect(decideAdminRequest("/admin", null)).toBe("not-found");
    expect(decideAdminRequest("/admin/orders", null)).toBe("not-found");
  });

  it("lets a role through exactly where its keys reach", () => {
    const editor = presetAccess("role-catalog");
    expect(decideAdminRequest("/admin", editor)).toBe("allow");
    expect(decideAdminRequest(`/admin/products/${SAMPLE_ID}`, editor)).toBe("allow");
    expect(decideAdminRequest("/admin/products/new", editor)).toBe("not-found");
    expect(decideAdminRequest("/admin/orders", editor)).toBe("not-found");
    expect(decideAdminRequest("/admin/settings", presetAccess("role-viewer"))).toBe("allow");
    expect(decideAdminRequest("/admin/settings/appearance", presetAccess("role-support"))).toBe("not-found");
  });

  it("keeps unlisted paths for Owners, even from an Admin holding every key", () => {
    expect(decideAdminRequest("/admin/unlisted", presetAccess("role-admin"))).toBe("not-found");
    expect(decideAdminRequest("/admin/unlisted", presetAccess(OWNER_ROLE_ID))).toBe("allow");
  });

  it("sends a password change first, wherever the path leads", () => {
    const due = { mustChangePassword: true };
    expect(decideAdminRequest("/admin", presetAccess(OWNER_ROLE_ID, due))).toBe("change-password");
    expect(decideAdminRequest("/admin/orders", presetAccess("role-support", due))).toBe("change-password");
    expect(decideAdminRequest("/admin/users", presetAccess("role-support", due))).toBe("change-password");
  });
});

/**
 * A URL keeps its escapes in `pathname`, and Next.js serves the page of the decoded path: the proxy
 * judges `requestPathOf(pathname)`, so no way of writing a path takes it past its rule.
 */
describe("request paths", () => {
  /** The pathname a browser sends for `path`: what the proxy reads from `request.nextUrl`. */
  const sent = (path: string) => new URL(path, "https://sotto.test").pathname;
  const judged = (path: string) => requestPathOf(sent(path)) ?? "unreadable";

  it("reads an escaped path as the page it opens", () => {
    expect(sent("/%61dmin/users")).toBe("/%61dmin/users");
    expect(judged("/%61dmin/users")).toBe("/admin/users");
    expect(judged("/admin/products/%6eew/")).toBe("/admin/products/new");
    expect(judged("/admin/products/%6E%65%77")).toBe("/admin/products/new");
    expect(judged("/admin")).toBe("/admin");
    expect(judged("/")).toBe("/");
  });

  it("keeps an escaped admin path in the admin, and its rule with it", () => {
    for (const path of ["/%61dmin", "/%61dmin/users", "/ad%6Din/orders/", "/%61%64%6d%69%6e/audit"]) {
      expect(isAdminPath(judged(path)), path).toBe(true);
      expect(decideAdminRequest(judged(path), null), path).toBe("not-found");
    }
    expect(adminPathRequirement(judged("/%61dmin/users"))).toBe("users.view");
    expect(isAdminPath(judged("/%61dministrator"))).toBe(false);
  });

  it("reads an escaped new as the page of its own, never as an id", () => {
    const editor = presetAccess("role-catalog");
    for (const path of ["/admin/products/%6eew", "/admin/products/n%65w/", "/admin/%70roducts/new"]) {
      expect(adminPathRequirement(judged(path)), path).toBe("products.create");
      expect(decideAdminRequest(judged(path), editor), path).toBe("not-found");
    }
    expect(decideAdminRequest(judged(`/admin/products/%73ample-id`), editor)).toBe("allow");
  });

  it("gives up on a path that does not decode", () => {
    for (const path of ["/admin/%E0%A4%A", "/admin/100%", "/%61dmin/%zz"]) expect(requestPathOf(sent(path)), path).toBeNull();
  });
});

describe("visibleAdminSections", () => {
  const SHOP_SECTIONS: AdminSectionKey[] = [
    "overview",
    "orders",
    "products",
    "categories",
    "coupons",
    "customers",
    "reviews",
    "messages",
    "newsletter",
    "settings",
  ];

  it.each([
    [OWNER_ROLE_ID, [...SHOP_SECTIONS, "users", "roles", "audit"]],
    ["role-admin", [...SHOP_SECTIONS, "users", "roles", "audit"]],
    ["role-manager", SHOP_SECTIONS],
    ["role-catalog", ["overview", "products", "categories"]],
    ["role-warehouse", ["overview", "orders", "products"]],
    ["role-support", ["overview", "orders", "customers", "reviews", "messages", "newsletter"]],
    ["role-viewer", SHOP_SECTIONS],
  ] as const)("lists what %s opens, in navigation order", (roleId, sections) => {
    expect(visibleAdminSections(presetAccess(roleId))).toEqual(sections);
  });
});
