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
import type { Permission } from "@/domain/access";
import { DEFAULT_APPEARANCE, getTemplate, sameAppearance, type Appearance } from "@/domain/appearance";
import { createSession } from "@/lib/auth";
import { baseCookieOptions, COOKIE_MAX_AGE, COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import { parseAppearanceFile, toAppearanceFile } from "@/lib/validation/admin/appearance";
import {
  APPEARANCE_REVISION_LIMIT,
  getAdminAppearance,
  getAppearancePreview,
  restoreAppearanceRevision,
  saveAppearance,
  saveAppearanceDraft,
} from "@/server/admin";
import { APPEARANCE_SETTING_KEY, getStoreAppearance } from "@/server/appearance";
import { CacheTags } from "@/server/cache-tags";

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
  startSession,
  type StaffFixture,
} from "./support/staff";

/**
 * The appearance settings end to end below the browser: `appearance.view` opens them and
 * `appearance.edit` saves, restores and previews, each checked by the action and again by the
 * service; a save writes the setting and a revision together, expires the store's cached read and
 * is refused below AA; the history restores and undoes; a theme file survives export and import; a
 * preview draft is seen only by its own account while it may edit, and anyone can end a preview,
 * which deletes nobody's draft but their own. The store's setting is put back as it was afterwards.
 */

const SIGN_IN = { digest: expect.stringMatching(/^NEXT_REDIRECT;/) };
/** Well formed, never saved: a restore that passes the guard answers NOT_FOUND. */
const MISSING_REVISION = "cabcdefghijklmnopqrstuvwx";

function json(appearance: Appearance): string {
  return JSON.stringify(appearance);
}

/** Everything a refused call must leave alone. */
async function appearanceRecords() {
  const [setting, revisions, drafts] = await Promise.all([
    db.storeSetting.findUnique({ where: { key: APPEARANCE_SETTING_KEY }, select: { value: true, updatedAt: true, updatedById: true } }),
    db.appearanceRevision.count(),
    db.appearanceDraft.findMany({ orderBy: { userId: "asc" }, select: { userId: true, updatedAt: true } }),
  ]);
  return { setting, revisions, drafts };
}

/** A browser holding `userId`'s session and the preview cookie, as one that started a preview has. */
async function previewingBrowser(userId: string | null): Promise<CookieJar> {
  const jar = new CookieJar();
  if (userId) jar.set(COOKIE_NAMES.session, await startSession(userId), baseCookieOptions(COOKIE_MAX_AGE.session));
  jar.set(COOKIE_NAMES.appearancePreview, "1", baseCookieOptions(COOKIE_MAX_AGE.appearancePreview));
  return jar;
}

interface GuardCase {
  name: string;
  /** An action answers a refused staff member with FORBIDDEN and a refresh; a write service with FORBIDDEN; a read with not found. */
  kind: "action" | "write" | "read";
  needs: Permission;
  run: () => Promise<unknown>;
}

const GUARDS: GuardCase[] = [
  { name: "saveAppearanceAction", kind: "action", needs: "appearance.edit", run: () => saveAppearanceAction({ appearance: json(DEFAULT_APPEARANCE), note: "Guard" }) },
  { name: "restoreAppearanceRevisionAction", kind: "action", needs: "appearance.edit", run: () => restoreAppearanceRevisionAction(MISSING_REVISION) },
  { name: "startAppearancePreviewAction", kind: "action", needs: "appearance.edit", run: () => startAppearancePreviewAction(json(DEFAULT_APPEARANCE)) },
  { name: "saveAppearance", kind: "write", needs: "appearance.edit", run: () => saveAppearance(DEFAULT_APPEARANCE, "Guard") },
  { name: "restoreAppearanceRevision", kind: "write", needs: "appearance.edit", run: () => restoreAppearanceRevision(MISSING_REVISION) },
  { name: "saveAppearanceDraft", kind: "write", needs: "appearance.edit", run: () => saveAppearanceDraft(DEFAULT_APPEARANCE) },
  { name: "getAdminAppearance", kind: "read", needs: "appearance.view", run: () => getAdminAppearance() },
];

describe.skipIf(!hasSeededDatabase)("admin appearance", () => {
  const run = randomBytes(3).toString("hex");
  const domain = `itest-appearance-${run}.example`;
  const adminJar = new CookieJar();
  const customerJar = new CookieJar();
  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  const asCustomer = <T>(work: () => Promise<T>) => runInRequest(customerJar, work);
  const signedOut = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);
  let adminId = "";
  let customer: { id: string };
  let previousSetting: { value: unknown } | null = null;
  /** Staff this file made, whose revisions and drafts go when it is done (neither has a foreign key). */
  const staffIds: string[] = [];
  const staff = async (role: Parameters<typeof createStaff>[0]): Promise<StaffFixture> => {
    const made = await createStaff(role);
    staffIds.push(made.id);
    return made;
  };

  beforeAll(async () => {
    previousSetting = await db.storeSetting.findUnique({ where: { key: APPEARANCE_SETTING_KEY }, select: { value: true } });
    const [admin, customerAccount] = await Promise.all(
      ["Owner", "Customer"].map((label) =>
        db.user.create({
          data: { email: `${label.toLowerCase()}@${domain}`, passwordHash: "not-a-real-hash", firstName: "Test", lastName: label },
          select: { id: true },
        }),
      ),
    );
    await grantOwner(admin.id);
    adminId = admin.id;
    customer = customerAccount;
    await runInRequest(adminJar, () => createSession(admin.id));
    await runInRequest(customerJar, () => createSession(customer.id));
  });

  afterAll(async () => {
    const authors = [adminId, ...staffIds];
    await db.appearanceRevision.deleteMany({ where: { authorId: { in: authors } } });
    await db.appearanceDraft.deleteMany({ where: { userId: { in: authors } } });
    if (previousSetting) {
      await db.storeSetting.update({ where: { key: APPEARANCE_SETTING_KEY }, data: { value: previousSetting.value as object } });
    } else {
      await db.storeSetting.deleteMany({ where: { key: APPEARANCE_SETTING_KEY } });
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
      const before = await appearanceRecords();
      await expect(asAccount(null, guard.run)).rejects.toMatchObject(SIGN_IN);
      expect(await appearanceRecords()).toEqual(before);
    });

    it("answers a customer with not found and changes nothing", async () => {
      const before = await appearanceRecords();
      await expectNotFoundDigest(asAccount(customer, guard.run));
      expect(await appearanceRecords()).toEqual(before);
      expect(updateTags()).toEqual([]);
    });

    it("refuses staff holding everything but what it needs, and changes nothing", async () => {
      const lacking = await staff(everythingBut(guard.needs));
      const before = await appearanceRecords();
      if (guard.kind === "read") {
        await expectNotFoundDigest(asAccount(lacking, guard.run));
      } else {
        const result = (await asAccount(lacking, guard.run)) as Parameters<typeof expectForbidden>[0];
        expectForbidden(result);
        // An action re-renders the page, so the control the role lacks disappears.
        if (guard.kind === "action") expect(cacheCalls).toContainEqual({ fn: "refresh", args: [] });
      }
      expect(await appearanceRecords()).toEqual(before);
      expect(updateTags()).toEqual([]);
    });

    it("lets staff holding exactly what it needs past the guard", async () => {
      const holder = await staff(exactly(guard.needs));
      const result = await asAccount(holder, guard.run);
      expect(result).not.toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    });
  });

  describe("roles", () => {
    it("opens the editor view only without appearance.edit, and refuses every change", async () => {
      const viewer = await staff("role-viewer");
      const opened = await asAccount(viewer, () => getAdminAppearance());
      expect(opened.readOnlyReason).toBe("View only. Your role, Viewer, can't change the appearance.");
      expect(opened.draft).toBeNull();

      const before = await appearanceRecords();
      const refusals = [
        await asAccount(viewer, () => saveAppearanceAction({ appearance: json(DEFAULT_APPEARANCE), note: "" })),
        await asAccount(viewer, () => restoreAppearanceRevisionAction(MISSING_REVISION)),
        await asAccount(viewer, () => startAppearancePreviewAction(json(DEFAULT_APPEARANCE))),
      ];
      for (const refusal of refusals) {
        expect(refusal).toMatchObject({
          ok: false,
          error: { code: "FORBIDDEN", message: "Your role, Viewer, can't change the appearance. Ask an Owner or someone who manages staff if you need it." },
        });
      }
      expect(await appearanceRecords()).toEqual(before);
    });

    it("opens the editor fully to the Owner and to roles that may edit", async () => {
      expect((await asAdmin(() => getAdminAppearance())).readOnlyReason).toBeNull();
      const admin = await staff("role-admin");
      expect((await asAccount(admin, () => getAdminAppearance())).readOnlyReason).toBeNull();
      const manager = await staff("role-manager");
      expect((await asAccount(manager, () => getAdminAppearance())).readOnlyReason).toBe("View only. Your role, Manager, can't change the appearance.");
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
    it("shows the draft to its own account only, resumes it in the editor, and ends cleanly", async () => {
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

    it("shows each editor their own draft, never another's", async () => {
      const [first, second] = [await staff(exactly("appearance.edit")), await staff(exactly("appearance.edit"))];
      const firstDraft = getTemplate("cyanotype").appearance;
      const secondDraft = getTemplate("warm-analog").appearance;
      expect((await asAccount(first, () => startAppearancePreviewAction(json(firstDraft)))).ok).toBe(true);
      expect((await asAccount(second, () => startAppearancePreviewAction(json(secondDraft)))).ok).toBe(true);

      expect(await asAccount(first, () => getAppearancePreview())).toEqual(firstDraft);
      expect(await asAccount(second, () => getAppearancePreview())).toEqual(secondDraft);
      expect((await asAccount(first, () => getAdminAppearance())).draft).toEqual(firstDraft);
    });

    it("ignores a draft once its account may no longer edit", async () => {
      // A role edit leaves drafts alone (only the access services delete them): the preview must not show one.
      const viewer = await staff("role-viewer");
      await db.appearanceDraft.create({ data: { userId: viewer.id, value: getTemplate("signal").appearance } });
      expect(await runInRequest(await previewingBrowser(viewer.id), () => getAppearancePreview())).toBeNull();
      expect((await asAccount(viewer, () => getAdminAppearance())).draft).toBeNull();
    });

    it("ends for anyone, signed in or not, and deletes only the caller's own draft", async () => {
      const editor = await staff(exactly("appearance.edit"));
      const viewer = await staff("role-viewer");
      await asAccount(editor, () => startAppearancePreviewAction(json(getTemplate("signal").appearance)));
      await db.appearanceDraft.create({ data: { userId: viewer.id, value: getTemplate("measured").appearance } });
      const draftsOf = async () =>
        (await db.appearanceDraft.findMany({ where: { userId: { in: [editor.id, viewer.id] } }, select: { userId: true } })).map((row) => row.userId).sort();

      for (const account of [null, customer.id]) {
        const browser = await previewingBrowser(account);
        resetCacheCalls();
        expect(await runInRequest(browser, () => endAppearancePreviewAction())).toMatchObject({ ok: true });
        expect(browser.has(COOKIE_NAMES.appearancePreview)).toBe(false);
        expect(cacheCalls).toContainEqual({ fn: "refresh", args: [] });
        expect(await draftsOf()).toEqual([editor.id, viewer.id].sort());
      }

      // Staff who lost appearance.edit can still clear their browser, and their leftover draft goes.
      const viewerBrowser = await previewingBrowser(viewer.id);
      expect(await runInRequest(viewerBrowser, () => endAppearancePreviewAction())).toMatchObject({ ok: true });
      expect(viewerBrowser.has(COOKIE_NAMES.appearancePreview)).toBe(false);
      expect(await draftsOf()).toEqual([editor.id]);
      expect(await asAccount(editor, () => getAppearancePreview())).toEqual(getTemplate("signal").appearance);
    });
  });
});
