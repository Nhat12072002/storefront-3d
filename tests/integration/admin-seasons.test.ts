import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import { saveSeasonsAction } from "@/actions/admin/seasons";
import { contrastRatio } from "@/domain/appearance";
import { DEFAULT_SEASONS, sameSeasonSettings, SEASON_IDS, type SeasonSettings } from "@/domain/seasons";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getAdminSeasons } from "@/server/admin";
import { getStoreAppearance } from "@/server/appearance";
import { CacheTags } from "@/server/cache-tags";
import { getSeasonSettings, getStoreSeason, SEASONS_SETTING_KEY } from "@/server/seasons";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { CookieJar, runInRequest } from "./support/request-context";
import { grantOwner } from "./support/staff";

/**
 * The seasonal effects below the browser: only administrators reach them; a save replaces the
 * whole document, expires the store's cached reads and is refused when a season does not fit the
 * schema; the store then shows the season the settings choose, fitted to the saved appearance.
 * The store's setting is put back as it was afterwards.
 */

const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";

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
  const customerJar = new CookieJar();
  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  const asCustomer = <T>(work: () => Promise<T>) => runInRequest(customerJar, work);
  const signedOut = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);
  let previousSetting: { value: unknown } | null = null;

  beforeAll(async () => {
    previousSetting = await db.storeSetting.findUnique({ where: { key: SEASONS_SETTING_KEY }, select: { value: true } });
    const [admin, customer] = await Promise.all(
      ["Owner", "Customer"].map((label) =>
        db.user.create({
          data: { email: `${label.toLowerCase()}@${domain}`, passwordHash: "not-a-real-hash", firstName: "Test", lastName: label },
          select: { id: true },
        }),
      ),
    );
    await grantOwner(admin.id);
    await runInRequest(adminJar, () => createSession(admin.id));
    await runInRequest(customerJar, () => createSession(customer.id));
  });

  afterAll(async () => {
    if (previousSetting) {
      await db.storeSetting.update({ where: { key: SEASONS_SETTING_KEY }, data: { value: previousSetting.value as object } });
    } else {
      await db.storeSetting.deleteMany({ where: { key: SEASONS_SETTING_KEY } });
    }
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  describe("access", () => {
    it("answers customers with not found and sends visitors to sign in", async () => {
      const save = () => saveSeasonsAction(JSON.stringify(DEFAULT_SEASONS));
      await expect(asCustomer(save)).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
      await expect(signedOut(save)).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;/) });
      await expect(asCustomer(() => getAdminSeasons())).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
      expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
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
