import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import type { ReactElement } from "react";

import { SettingsIndex, type SettingsCardProps } from "@/components/admin/settings/settings-index";
import { routes } from "@/config/routes";
import { OWNER_ROLE_ID } from "@/domain/access";
import { db } from "@/lib/db";

import { hasSeededDatabase } from "../setup/test-db";
import { asAccount, createStaff, destroyStaff, everythingBut, exactly, expectNotFoundDigest } from "./support/staff";

/**
 * The settings index: it opens with either settings page's view key, lists only the pages the role
 * may open, and numbers the cards by what shows, so no number gives away a page left out.
 */

type Card = Pick<SettingsCardProps, "number" | "title" | "href">;

const APPEARANCE: Omit<Card, "number"> = { title: "Appearance", href: routes.adminAppearance() };
const SEASONS: Omit<Card, "number"> = { title: "Seasonal effects", href: routes.adminSeasons() };

describe.skipIf(!hasSeededDatabase)("admin settings index", () => {
  const domain = `itest-settings-${randomBytes(3).toString("hex")}.example`;
  let customer: { id: string };

  /** The cards the index renders for `account`, as numbered. */
  async function cardsFor(account: { id: string }): Promise<Card[]> {
    const list = (await asAccount(account, () => SettingsIndex())) as ReactElement<{ children: ReactElement<SettingsCardProps>[] }>;
    return list.props.children.map(({ props }) => ({ number: props.number, title: props.title, href: props.href }));
  }

  beforeAll(async () => {
    customer = await db.user.create({
      data: { email: `customer@${domain}`, passwordHash: "not-a-real-hash", firstName: "Test", lastName: "Customer" },
      select: { id: true },
    });
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
  });

  it("lists both pages, in order, to a role that opens both", async () => {
    for (const role of [OWNER_ROLE_ID, "role-viewer", "role-manager"]) {
      expect(await cardsFor(await createStaff(role))).toEqual([
        { number: "01", ...APPEARANCE },
        { number: "02", ...SEASONS },
      ]);
    }
  });

  it("lists only the page a role opens, numbered from 01", async () => {
    expect(await cardsFor(await createStaff(exactly("seasons.view")))).toEqual([{ number: "01", ...SEASONS }]);
    expect(await cardsFor(await createStaff(exactly("appearance.view")))).toEqual([{ number: "01", ...APPEARANCE }]);
  });

  it("is not found for staff who open neither page, nor for a customer", async () => {
    const neither = await createStaff(everythingBut({ anyOf: ["appearance.view", "seasons.view"] }));
    await expectNotFoundDigest(asAccount(neither, () => SettingsIndex()));
    await expectNotFoundDigest(asAccount(customer, () => SettingsIndex()));
  });

  it("sends a signed-out visitor to sign in", async () => {
    await expect(asAccount(null, () => SettingsIndex())).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;/) });
  });
});
