import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import {
  endAppearancePreviewAction,
  restoreAppearanceRevisionAction,
  saveAppearanceAction,
  startAppearancePreviewAction,
} from "@/actions/admin/appearance";
import { DEFAULT_APPEARANCE, getTemplate, sameAppearance, type Appearance } from "@/domain/appearance";
import { createSession } from "@/lib/auth";
import { COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import { parseAppearanceFile, toAppearanceFile } from "@/lib/validation/admin/appearance";
import { APPEARANCE_REVISION_LIMIT, getAdminAppearance, getAppearancePreview } from "@/server/admin";
import { APPEARANCE_SETTING_KEY, getStoreAppearance } from "@/server/appearance";
import { CacheTags } from "@/server/cache-tags";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { CookieJar, runInRequest } from "./support/request-context";
import { grantOwner } from "./support/staff";

/**
 * The appearance settings end to end below the browser: only administrators reach them; a save
 * writes the setting and a revision together, expires the store's cached read and is refused
 * below AA; the history restores and undoes; a theme file survives export and import; a preview
 * draft is seen by its administrator only. The store's setting is put back as it was afterwards.
 */

const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";

function json(appearance: Appearance): string {
  return JSON.stringify(appearance);
}

describe.skipIf(!hasSeededDatabase)("admin appearance", () => {
  const run = randomBytes(3).toString("hex");
  const domain = `itest-appearance-${run}.example`;
  const adminJar = new CookieJar();
  const customerJar = new CookieJar();
  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  const asCustomer = <T>(work: () => Promise<T>) => runInRequest(customerJar, work);
  const signedOut = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);
  let adminId = "";
  let previousSetting: { value: unknown } | null = null;

  beforeAll(async () => {
    previousSetting = await db.storeSetting.findUnique({ where: { key: APPEARANCE_SETTING_KEY }, select: { value: true } });
    const [admin, customer] = await Promise.all(
      ["Owner", "Customer"].map((label) =>
        db.user.create({
          data: { email: `${label.toLowerCase()}@${domain}`, passwordHash: "not-a-real-hash", firstName: "Test", lastName: label },
          select: { id: true },
        }),
      ),
    );
    await grantOwner(admin.id);
    adminId = admin.id;
    await runInRequest(adminJar, () => createSession(admin.id));
    await runInRequest(customerJar, () => createSession(customer.id));
  });

  afterAll(async () => {
    await db.appearanceRevision.deleteMany({ where: { authorId: adminId } });
    await db.appearanceDraft.deleteMany({ where: { userId: adminId } });
    if (previousSetting) {
      await db.storeSetting.update({ where: { key: APPEARANCE_SETTING_KEY }, data: { value: previousSetting.value as object } });
    } else {
      await db.storeSetting.deleteMany({ where: { key: APPEARANCE_SETTING_KEY } });
    }
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  describe("access", () => {
    it("answers customers with not found and sends visitors to sign in", async () => {
      const save = () => saveAppearanceAction({ appearance: json(DEFAULT_APPEARANCE), note: "" });
      await expect(asCustomer(save)).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
      await expect(signedOut(save)).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;/) });
      await expect(asCustomer(() => getAdminAppearance())).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
      await expect(asCustomer(() => startAppearancePreviewAction(json(DEFAULT_APPEARANCE)))).rejects.toMatchObject({
        digest: NOT_FOUND_DIGEST,
      });
      await expect(asCustomer(() => restoreAppearanceRevisionAction("cabcdefghijklmnopqrstuvwx"))).rejects.toMatchObject({
        digest: NOT_FOUND_DIGEST,
      });
      expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
    });
  });

  describe("saving", () => {
    it("stores the appearance with a revision and expires the store's cached read", async () => {
      const studio = getTemplate("dark-studio").appearance;
      const result = await asAdmin(() => saveAppearanceAction({ appearance: json(studio), note: "Dark for the winter" }));
      expect(result.ok).toBe(true);
      expect(cacheCalls).toContainEqual({ fn: "updateTag", args: [CacheTags.appearance] });

      expect(sameAppearance(await getStoreAppearance(), studio)).toBe(true);
      const admin = await asAdmin(() => getAdminAppearance());
      expect(sameAppearance(admin.appearance, studio)).toBe(true);
      expect(admin.updatedBy).toBe("Test Owner");
      expect(admin.revisions[0]).toMatchObject({ note: "Dark for the winter", isCurrent: true, template: "dark-studio", mode: "dark" });
    });

    it("refuses a theme below AA and names the pairs, changing nothing", async () => {
      const before = await getStoreAppearance();
      const faded = structuredClone(getTemplate("bright-gallery").appearance);
      faded.colors.inkMuted = "#c9c8c2";
      faded.colors.blueprint = "#f0a090";
      const result = await asAdmin(() => saveAppearanceAction({ appearance: json(faded), note: "" }));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("VALIDATION");
        expect(result.error.message).toMatch(/below WCAG AA contrast/);
        expect(result.error.fieldErrors?.contrast?.some((line) => line.startsWith("Secondary text on the page ground"))).toBe(true);
      }
      expect(sameAppearance(await getStoreAppearance(), before)).toBe(true);
      expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
    });

    it("refuses tokens out of range, a theme that is not JSON, and an overlong note", async () => {
      const wild = structuredClone(DEFAULT_APPEARANCE) as unknown as { type: { steps: { body: { max: number } } } };
      wild.type.steps.body.max = 99;
      const outOfRange = await asAdmin(() => saveAppearanceAction({ appearance: JSON.stringify(wild), note: "" }));
      expect(outOfRange.ok).toBe(false);
      if (!outOfRange.ok) expect(outOfRange.error.fieldErrors?.tokens?.[0]).toMatch(/^type\.steps\.body\.max: /);

      const notJson = await asAdmin(() => saveAppearanceAction({ appearance: "{", note: "" }));
      expect(notJson.ok).toBe(false);

      const longNote = await asAdmin(() => saveAppearanceAction({ appearance: json(DEFAULT_APPEARANCE), note: "x".repeat(121) }));
      expect(longNote.ok).toBe(false);
    });

    it("saves an imported theme file like any other", async () => {
      const exported = toAppearanceFile(getTemplate("cyanotype").appearance, "Cyanotype", new Date());
      const imported = parseAppearanceFile(JSON.stringify(exported));
      expect(imported.ok).toBe(true);
      if (!imported.ok) return;
      const result = await asAdmin(() => saveAppearanceAction({ appearance: json(imported.appearance), note: "Imported" }));
      expect(result.ok).toBe(true);
      expect((await getStoreAppearance()).template).toBe("cyanotype");
    });
  });

  describe("history", () => {
    it("undoes the last save by restoring the version before it, as a new save", async () => {
      await asAdmin(() => saveAppearanceAction({ appearance: json(getTemplate("signal").appearance), note: "Signal" }));
      await asAdmin(() => saveAppearanceAction({ appearance: json(getTemplate("warm-analog").appearance), note: "Warm" }));
      const { revisions } = await asAdmin(() => getAdminAppearance());
      expect(revisions[0]).toMatchObject({ note: "Warm", isCurrent: true });
      expect(revisions[1]).toMatchObject({ note: "Signal", isCurrent: false });

      resetCacheCalls();
      const undo = await asAdmin(() => restoreAppearanceRevisionAction(revisions[1].id));
      expect(undo.ok).toBe(true);
      expect(cacheCalls).toContainEqual({ fn: "updateTag", args: [CacheTags.appearance] });
      expect((await getStoreAppearance()).template).toBe("signal");

      const after = await asAdmin(() => getAdminAppearance());
      expect(after.revisions[0]).toMatchObject({ template: "signal", isCurrent: true });
      expect(after.revisions[0].note).toMatch(/^Restored the version of /);
      // The undone version is still there, so the undo can be undone.
      expect(after.revisions.some((revision) => revision.note === "Warm")).toBe(true);
    });

    it("refuses an id that is malformed or gone", async () => {
      const malformed = await asAdmin(() => restoreAppearanceRevisionAction("../../etc/passwd"));
      expect(malformed).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      const gone = await asAdmin(() => restoreAppearanceRevisionAction("cabcdefghijklmnopqrstuvwx"));
      expect(gone).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    });

    it(`keeps the newest ${APPEARANCE_REVISION_LIMIT} versions`, async () => {
      const looks = [getTemplate("measured").appearance, getTemplate("bright-gallery").appearance];
      for (let index = 0; index < APPEARANCE_REVISION_LIMIT + 2; index += 1) {
        await asAdmin(() => saveAppearanceAction({ appearance: json(looks[index % 2]), note: `Save ${index}` }));
      }
      expect(await db.appearanceRevision.count()).toBe(APPEARANCE_REVISION_LIMIT);
      const { revisions } = await asAdmin(() => getAdminAppearance());
      expect(revisions).toHaveLength(APPEARANCE_REVISION_LIMIT);
      expect(revisions[0].note).toBe(`Save ${APPEARANCE_REVISION_LIMIT + 1}`);
    });
  });

  describe("preview", () => {
    it("shows the draft to its administrator only, resumes it in the editor, and ends cleanly", async () => {
      const saved = await getStoreAppearance();
      const draft = structuredClone(getTemplate("dark-studio").appearance);
      draft.colors.blueprint = "#7f9bff";

      const started = await asAdmin(() => startAppearancePreviewAction(json(draft)));
      expect(started.ok).toBe(true);
      expect(adminJar.get(COOKIE_NAMES.appearancePreview)?.value).toBe("1");
      expect(await asAdmin(() => getAppearancePreview())).toEqual(draft);
      expect((await asAdmin(() => getAdminAppearance())).draft).toEqual(draft);

      // A customer who copies the cookie sees the saved store.
      customerJar.set(COOKIE_NAMES.appearancePreview, "1");
      expect(await asCustomer(() => getAppearancePreview())).toBeNull();
      expect(await signedOut(() => getAppearancePreview())).toBeNull();
      // Previewing saves nothing.
      expect(sameAppearance(await getStoreAppearance(), saved)).toBe(true);

      const ended = await asAdmin(() => endAppearancePreviewAction());
      expect(ended.ok).toBe(true);
      expect(adminJar.has(COOKIE_NAMES.appearancePreview)).toBe(false);
      expect(await asAdmin(() => getAppearancePreview())).toBeNull();
      expect((await asAdmin(() => getAdminAppearance())).draft).toBeNull();
    });

    it("ends when the draft is saved", async () => {
      const draft = getTemplate("bright-gallery").appearance;
      await asAdmin(() => startAppearancePreviewAction(json(draft)));
      const saved = await asAdmin(() => saveAppearanceAction({ appearance: json(draft), note: "From the preview" }));
      expect(saved.ok).toBe(true);
      expect(adminJar.has(COOKIE_NAMES.appearancePreview)).toBe(false);
      expect(await db.appearanceDraft.count({ where: { userId: adminId } })).toBe(0);
    });

    it("refuses a draft that is not an appearance", async () => {
      const result = await asAdmin(() => startAppearancePreviewAction(JSON.stringify({ colors: {} })));
      expect(result.ok).toBe(false);
      expect(adminJar.has(COOKIE_NAMES.appearancePreview)).toBe(false);
    });
  });
});
