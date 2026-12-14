import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import { saveSeasonsAction } from "@/actions/admin/seasons";
import type { Permission } from "@/domain/access";
import { contrastRatio } from "@/domain/appearance";
import { DEFAULT_SEASONS, sameSeasonSettings, SEASON_IDS, type SeasonSettings } from "@/domain/seasons";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getAdminSeasons, saveSeasons } from "@/server/admin";
import { getStoreAppearance } from "@/server/appearance";
import { CacheTags } from "@/server/cache-tags";
import { getSeasonSettings, getStoreSeason, SEASONS_SETTING_KEY } from "@/server/seasons";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { CookieJar, runInRequest } from "./support/request-context";
import {
  asAccount,
  createStaff,
  destroyStaff,
  everythingBut,
  exactly,
  expectForbidden,
  expectNotFoundDigest,
  grantOwner,
} from "./support/staff";

/**
 * The seasonal effects below the browser: `seasons.view` opens them and `seasons.edit` saves,
 * checked by the action and again by the service; a save replaces the whole document, expires the
 * store's cached reads and is refused when a season does not fit the schema; the store then shows
 * the season the settings choose, fitted to the saved appearance. The store's setting is put back
 * as it was afterwards.
 */

const SIGN_IN = { digest: expect.stringMatching(/^NEXT_REDIRECT;/) };

/** What a refused call must leave alone. */
async function seasonsRecord() {
  return db.storeSetting.findUnique({ where: { key: SEASONS_SETTING_KEY }, select: { value: true, updatedAt: true, updatedById: true } });
}

interface GuardCase {
  name: string;
  /** An action answers a refused staff member with FORBIDDEN and a refresh; a write service with FORBIDDEN; a read with not found. */
  kind: "action" | "write" | "read";
  needs: Permission;
  run: () => Promise<unknown>;
}

const GUARDS: GuardCase[] = [
  { name: "saveSeasonsAction", kind: "action", needs: "seasons.edit", run: () => saveSeasonsAction(JSON.stringify(DEFAULT_SEASONS)) },
  { name: "saveSeasons", kind: "write", needs: "seasons.edit", run: () => saveSeasons(DEFAULT_SEASONS) },
  { name: "getAdminSeasons", kind: "read", needs: "seasons.view", run: () => getAdminSeasons() },
];

/** Every season off but `forced`, which is switched on with a ribbon. */
function forcedValentine(): SeasonSettings {
  const settings = structuredClone(DEFAULT_SEASONS);
  for (const id of SEASON_IDS) settings.seasons[id].mode = "off";
  settings.seasons.valentine = {
    ...settings.seasons.valentine,
    mode: "on",
    intensity: "festive",
    tint: "#ffd1dc",
    ribbon: { enabled: true, text: "For two", linkLabel: "Shop gifts", href: "/shop" },
    accent: { enabled: true, color: "#c2185b" },
  };
  return settings;
}

describe.skipIf(!hasSeededDatabase)("admin seasons", () => {
  const run = randomBytes(3).toString("hex");
  const domain = `itest-seasons-${run}.example`;
  const adminJar = new CookieJar();
  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  let customer: { id: string };
  let previousSetting: { value: unknown } | null = null;

  beforeAll(async () => {
    previousSetting = await db.storeSetting.findUnique({ where: { key: SEASONS_SETTING_KEY }, select: { value: true } });
    const [admin, customerAccount] = await Promise.all(
      ["Owner", "Customer"].map((label) =>
        db.user.create({
          data: { email: `${label.toLowerCase()}@${domain}`, passwordHash: "not-a-real-hash", firstName: "Test", lastName: label },
          select: { id: true },
        }),
      ),
    );
    await grantOwner(admin.id);
    customer = customerAccount;
    await runInRequest(adminJar, () => createSession(admin.id));
  });

  afterAll(async () => {
    if (previousSetting) {
      await db.storeSetting.update({ where: { key: SEASONS_SETTING_KEY }, data: { value: previousSetting.value as object } });
    } else {
      await db.storeSetting.deleteMany({ where: { key: SEASONS_SETTING_KEY } });
    }
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  describe.each(GUARDS)("$name needs $needs", (guard) => {
    const updateTags = () => cacheCalls.filter((call) => call.fn === "updateTag");

    it("sends a signed-out visitor to sign in and changes nothing", async () => {
      const before = await seasonsRecord();
      await expect(asAccount(null, guard.run)).rejects.toMatchObject(SIGN_IN);
      expect(await seasonsRecord()).toEqual(before);
    });

    it("answers a customer with not found and changes nothing", async () => {
      const before = await seasonsRecord();
      await expectNotFoundDigest(asAccount(customer, guard.run));
      expect(await seasonsRecord()).toEqual(before);
      expect(updateTags()).toEqual([]);
    });

    it("refuses staff holding everything but what it needs, and changes nothing", async () => {
      const lacking = await createStaff(everythingBut(guard.needs));
      const before = await seasonsRecord();
      if (guard.kind === "read") {
        await expectNotFoundDigest(asAccount(lacking, guard.run));
      } else {
        const result = (await asAccount(lacking, guard.run)) as Parameters<typeof expectForbidden>[0];
        expectForbidden(result);
        // An action re-renders the page, so the control the role lacks disappears.
        if (guard.kind === "action") expect(cacheCalls).toContainEqual({ fn: "refresh", args: [] });
      }
      expect(await seasonsRecord()).toEqual(before);
      expect(updateTags()).toEqual([]);
    });

    it("lets staff holding exactly what it needs past the guard", async () => {
      const holder = await createStaff(exactly(guard.needs));
      const result = await asAccount(holder, guard.run);
      expect(result).not.toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    });
  });

  describe("roles", () => {
    it("opens the editor view only without seasons.edit, and refuses a save", async () => {
      const viewer = await createStaff("role-viewer");
      expect((await asAccount(viewer, () => getAdminSeasons())).readOnlyReason).toBe("View only. Your role, Viewer, can't change the seasons.");
      const before = await seasonsRecord();
      expect(await asAccount(viewer, () => saveSeasonsAction(JSON.stringify(DEFAULT_SEASONS)))).toMatchObject({
        ok: false,
        error: { code: "FORBIDDEN", message: "Your role, Viewer, can't change the seasons. Ask an Owner or someone who manages staff if you need it." },
      });
      expect(await seasonsRecord()).toEqual(before);
    });

    it("lets a Manager save the seasons, with the editor fully open", async () => {
      const manager = await createStaff("role-manager");
      expect((await asAccount(manager, () => getAdminSeasons())).readOnlyReason).toBeNull();
      const result = await asAccount(manager, () => saveSeasonsAction(JSON.stringify(forcedValentine())));
      expect(result).toMatchObject({ ok: true });
      expect((await asAdmin(() => getAdminSeasons())).updatedBy).toBe(`${manager.firstName} ${manager.lastName}`);
    });
  });

  describe("saving", () => {
    it("stores the seasons, expires the store's reads and shows the season they choose", async () => {
      const settings = forcedValentine();
      const result = await asAdmin(() => saveSeasonsAction(JSON.stringify(settings)));
      expect(result).toMatchObject({ ok: true, message: "Saved. The store follows the new seasons." });
      expect(cacheCalls).toContainEqual({ fn: "updateTag", args: [CacheTags.seasons] });

      expect(sameSeasonSettings(await getSeasonSettings(), settings)).toBe(true);
      const admin = await asAdmin(() => getAdminSeasons());
      expect(sameSeasonSettings(admin.settings, settings)).toBe(true);
      expect(admin.updatedBy).toBe("Test Owner");
      expect(admin.updatedAt).not.toBeNull();

      const season = await getStoreSeason();
      const appearance = await getStoreAppearance();
      expect(season).toMatchObject({
        id: "valentine",
        source: "forced",
        effect: "hearts",
        intensity: "festive",
        ribbon: { text: "For two", link: { label: "Shop gifts", href: "/shop" } },
      });
      if (!season) return;
      // A pale pink would vanish on a pale ground: the store draws a shade that reads.
      expect(contrastRatio(season.ink, appearance.colors.stone)).toBeGreaterThanOrEqual(3);
      expect(season.pages).not.toContain("checkout");
    });

    it("shows nothing once every season is off", async () => {
      const settings = structuredClone(DEFAULT_SEASONS);
      for (const id of SEASON_IDS) settings.seasons[id].mode = "off";
      expect((await asAdmin(() => saveSeasonsAction(JSON.stringify(settings)))).ok).toBe(true);
      expect(await getStoreSeason()).toBeNull();
    });

    it("refuses a season that does not fit, names it and changes nothing", async () => {
      const before = await getSeasonSettings();
      const settings = structuredClone(DEFAULT_SEASONS);
      settings.seasons.tet.ribbon = { enabled: true, text: "Chúc mừng", linkLabel: "Open", href: "javascript:alert(1)" };
      const result = await asAdmin(() => saveSeasonsAction(JSON.stringify(settings)));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("VALIDATION");
        expect(result.error.fieldErrors?.["tet.ribbon.href"]).toEqual(["Use a path in the store, such as /shop, or an https address."]);
        expect(result.error.fieldErrors?.problems?.[0]).toMatch(/^Tết Nguyên Đán, ribbon href: /);
      }
      const junk = await asAdmin(() => saveSeasonsAction("{"));
      expect(junk.ok).toBe(false);
      expect(sameSeasonSettings(await getSeasonSettings(), before)).toBe(true);
      expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
    });
  });

  describe("reading", () => {
    it("falls back to the shipped seasons when the saved document no longer fits", async () => {
      await db.storeSetting.upsert({
        where: { key: SEASONS_SETTING_KEY },
        create: { key: SEASONS_SETTING_KEY, value: { version: 0 } },
        update: { value: { version: 0 } },
      });
      const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
      try {
        expect(await getSeasonSettings()).toEqual(DEFAULT_SEASONS);
        expect(errors).toHaveBeenCalled();
      } finally {
        errors.mockRestore();
      }
    });
  });
});
