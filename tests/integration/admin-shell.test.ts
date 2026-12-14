import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import { isValidElement, Suspense, type ReactElement } from "react";

import AdminNotFound from "@/app/(admin)/admin/not-found";
import NotFound from "@/app/not-found";
import { StaffNotFoundNote } from "@/components/admin/access/staff-not-found-note";
import { AdminChrome, type AdminChromeProps } from "@/components/admin/shell/admin-chrome";
import { AdminNavList } from "@/components/admin/shell/admin-nav";
import type { AdminSectionKey } from "@/components/admin/shell/admin-sections";
import { AdminShell, AdminShellFallback } from "@/components/admin/shell/admin-shell";
import { Can } from "@/components/admin/shell/can";
import { AccountLink, AdminMenuLink } from "@/components/layout/account-link";
import { MenuLinkList } from "@/components/layout/menu-parts";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { OWNER_ROLE_ID } from "@/domain/access";
import { db } from "@/lib/db";

import { hasSeededDatabase } from "../setup/test-db";
import { asAccount, createStaff, destroyStaff, expectNotFoundDigest, type StaffFixture } from "./support/staff";

/**
 * What the admin's frame shows each role: the shell lists exactly the sections the role opens and the
 * counts it may see, and names the role; the static fallback gives nothing away; the store's header
 * offers the way into the admin to staff only; and the not-found screens add their staff note for
 * staff only.
 */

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
const EVERY_SECTION: AdminSectionKey[] = [...SHOP_SECTIONS, "users", "roles", "audit"];
const EVERY_BADGE: AdminSectionKey[] = ["messages", "orders", "reviews"];

/** Each preset: its name, the sections it opens, and the sections whose counts it sees. */
const PRESETS: [roleId: string, roleName: string, sections: AdminSectionKey[], badges: AdminSectionKey[]][] = [
  [OWNER_ROLE_ID, "Owner", EVERY_SECTION, EVERY_BADGE],
  ["role-admin", "Admin", EVERY_SECTION, EVERY_BADGE],
  ["role-manager", "Manager", SHOP_SECTIONS, EVERY_BADGE],
  ["role-catalog", "Catalog editor", ["overview", "products", "categories"], []],
  ["role-warehouse", "Warehouse", ["overview", "orders", "products"], ["orders"]],
  ["role-support", "Support", ["overview", "orders", "customers", "reviews", "messages", "newsletter"], EVERY_BADGE],
  ["role-viewer", "Viewer", SHOP_SECTIONS, EVERY_BADGE],
];

type Element = ReactElement<Record<string, unknown>>;

/** Every element of a rendered tree, props (fallbacks, notes) included, in document order. */
function elementsOf(tree: unknown): Element[] {
  const found: Element[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!isValidElement<Record<string, unknown>>(node)) return;
    found.push(node);
    Object.values(node.props).forEach(visit);
  };
  visit(tree);
  return found;
}

/** The words a tree prints: its text children, never its class names. */
function textOf(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: unknown }>(node)) return textOf(node.props.children);
  return "";
}

const linksTo = (tree: unknown, href: string): boolean => elementsOf(tree).some((element) => element.props.href === href);

describe.skipIf(!hasSeededDatabase)("admin shell", () => {
  const domain = `itest-shell-${randomBytes(3).toString("hex")}.example`;
  let customer: { id: string };
  let disabledStaff: StaffFixture;

  beforeAll(async () => {
    customer = await db.user.create({
      data: { email: `customer@${domain}`, passwordHash: "not-a-real-hash", firstName: "Test", lastName: "Customer" },
      select: { id: true },
    });
    disabledStaff = await createStaff(OWNER_ROLE_ID, { disabled: true });
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
  });

  describe("navigation", () => {
    it.each(PRESETS)("lists exactly what %s opens, with its counts, and names the role", async (roleId, roleName, sections, badges) => {
      const staff = await createStaff(roleId);
      const shell = (await asAccount(staff, () => AdminShell())) as ReactElement<AdminChromeProps>;
      expect(shell.type).toBe(AdminChrome);
      expect(shell.props.sections).toEqual(sections);
      expect(shell.props.identity).toEqual({ name: `${staff.firstName} ${staff.lastName}`, email: staff.email, roleName });
      expect(Object.keys(shell.props.badges).sort()).toEqual(badges);
    });

    it("words a count beside the section it belongs to", async () => {
      const shell = (await asAccount(await createStaff("role-warehouse"), () => AdminShell())) as ReactElement<AdminChromeProps>;
      const orders = shell.props.badges.orders;
      expect(orders?.spoken).toBe(`${orders?.value} to fulfil`);
    });

    it("is not found for a customer, and sends a visitor or a disabled account to sign in", async () => {
      await expectNotFoundDigest(asAccount(customer, () => AdminShell()));
      await expect(asAccount(disabledStaff, () => AdminShell())).rejects.toMatchObject({
        digest: expect.stringMatching(/^NEXT_REDIRECT;/),
      });
      await expect(asAccount(null, () => AdminShell())).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;/) });
    });

    it("renders only the sections it is given, each with its own number", () => {
      const list = AdminNavList({ pathname: "/admin/customers", sections: ["overview", "orders", "customers"] });
      const links = elementsOf(list).filter((element) => typeof element.props.href === "string");
      expect(links.map((link) => link.props.href)).toEqual([routes.admin(), routes.adminOrders(), routes.adminCustomers()]);
      expect(links.map((link) => textOf(link).slice(0, 2))).toEqual(["01", "02", "06"]);
      expect(links.map((link) => link.props["aria-current"])).toEqual([undefined, undefined, "page"]);
      expect(elementsOf(AdminNavList({ pathname: null, sections: [] })).filter((element) => element.type === "li")).toEqual([]);
    });

    it("waits with a fixed number of bars, whatever the role will see", () => {
      const bars = elementsOf(AdminShellFallback()).filter(
        (element) => element.type === Skeleton && element.props.className === "h-3.5 w-24",
      );
      expect(bars).toHaveLength(6);
      expect(textOf(AdminShellFallback())).toBe("");
    });
  });

  describe("Can", () => {
    it("shows its children to staff who hold the key, and nothing to anyone else", async () => {
      const holder = await createStaff(["coupons.manage"]);
      const other = await createStaff(["coupons.view"]);
      const render = () => Can({ permission: "coupons.manage", children: "New coupon" });
      expect(await asAccount(holder, render)).toBe("New coupon");
      expect(await asAccount(other, render)).toBeNull();
      expect(await asAccount(customer, render)).toBeNull();
      expect(await asAccount(null, render)).toBeNull();
      expect(await asAccount(disabledStaff, render)).toBeNull();
    });
  });

  describe("the store's way into the admin", () => {
    it.each(PRESETS.map(([roleId]) => roleId))("is offered to %s", async (roleId) => {
      const staff = await createStaff(roleId);
      expect(linksTo(await asAccount(staff, () => AccountLink()), routes.admin())).toBe(true);
      expect((await asAccount(staff, () => AdminMenuLink()))?.type).toBe(MenuLinkList);
    });

    it("is offered to a staff role holding no key at all", async () => {
      const bare = await createStaff([]);
      expect(linksTo(await asAccount(bare, () => AccountLink()), routes.admin())).toBe(true);
      expect(await asAccount(bare, () => AdminMenuLink())).not.toBeNull();
    });

    it("is never offered to a customer, a visitor or a disabled account", async () => {
      for (const account of [customer, null, disabledStaff]) {
        expect(linksTo(await asAccount(account, () => AccountLink()), routes.admin())).toBe(false);
        expect(await asAccount(account, () => AdminMenuLink())).toBeNull();
      }
      // The customer still gets their own account link.
      expect(linksTo(await asAccount(customer, () => AccountLink()), routes.account())).toBe(true);
    });
  });

  describe("the not-found note", () => {
    it("tells staff that their role may be why, and where their areas are", async () => {
      const note = await asAccount(await createStaff("role-support"), () => StaffNotFoundNote({}));
      expect(textOf(note)).toBe(
        "If you expected an admin page here, your role, Support, may not open it. The overview lists what you can open.",
      );
      expect(linksTo(note, routes.admin())).toBe(true);
    });

    it("is empty for a customer, a visitor and a disabled account", async () => {
      for (const account of [customer, null, disabledStaff]) {
        expect(await asAccount(account, () => StaffNotFoundNote({}))).toBeNull();
      }
    });

    it("sits under its own Suspense on the root and the admin not-found screens", () => {
      for (const screen of [NotFound(), AdminNotFound()]) {
        const boundary = elementsOf(screen).find(
          (element) => element.type === Suspense && isValidElement(element.props.children) && element.props.children.type === StaffNotFoundNote,
        );
        expect(boundary?.props.fallback).toBeNull();
      }
    });
  });
});
