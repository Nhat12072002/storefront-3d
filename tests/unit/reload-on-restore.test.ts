import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * ReloadOnRestore's listeners, on a stand-in window (the tests run in Node, and Playwright's Chrome
 * runs without the back/forward cache, so no end-to-end test can restore a page from it). Node's
 * EventTarget calls listeners in the order they were added, whatever their capture flag, so the
 * capture flag is checked on the registration and the order by adding the router's stand-in later.
 */

type ReloadOnRestoreModule = typeof import("@/components/account/reload-on-restore");

let win: EventTarget & { location: { reload: ReturnType<typeof vi.fn> } };
let rootStyle: { visibility: string };
let subject: ReloadOnRestoreModule;

beforeEach(async () => {
  // A fresh module per test: the listeners are added once per document (module state).
  vi.resetModules();
  win = Object.assign(new EventTarget(), { location: { reload: vi.fn() } });
  rootStyle = { visibility: "" };
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", { documentElement: { style: rootStyle } });
  subject = await import("@/components/account/reload-on-restore");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function pageshow(persisted: boolean): Event {
  return Object.assign(new Event("pageshow"), { persisted });
}

function storage(key: string): Event {
  return Object.assign(new Event("storage"), { key });
}

describe("ReloadOnRestore", () => {
  it("adds its listeners once per document, capturing pageshow and beforeunload", () => {
    const added = vi.spyOn(win, "addEventListener");
    subject.armReloadOnRestore();
    subject.armReloadOnRestore();
    expect(added.mock.calls).toEqual([
      ["pageshow", subject.reloadIfRestored, { capture: true }],
      ["beforeunload", subject.letReloadGo, { capture: true }],
      ["storage", subject.reloadIfSignedOutElsewhere],
    ]);
  });

  it("reloads a copy restored from the back/forward cache, hidden, and keeps the router from drawing it", () => {
    subject.armReloadOnRestore();
    const routerRestore = vi.fn();
    win.addEventListener("pageshow", routerRestore);

    win.dispatchEvent(pageshow(true));
    expect(win.location.reload).toHaveBeenCalledOnce();
    expect(rootStyle.visibility).toBe("hidden");
    expect(routerRestore).not.toHaveBeenCalled();
  });

  it("leaves a page that loads afresh alone", () => {
    subject.armReloadOnRestore();
    const routerRestore = vi.fn();
    win.addEventListener("pageshow", routerRestore);

    win.dispatchEvent(pageshow(false));
    expect(win.location.reload).not.toHaveBeenCalled();
    expect(rootStyle.visibility).toBe("");
    expect(routerRestore).toHaveBeenCalledOnce();
  });

  it("reloads when another tab of the browser signs out, and on no other storage change", () => {
    subject.armReloadOnRestore();
    win.dispatchEvent(storage("sotto:appearance"));
    expect(win.location.reload).not.toHaveBeenCalled();

    win.dispatchEvent(storage(subject.SIGNED_OUT_STORAGE_KEY));
    expect(win.location.reload).toHaveBeenCalledOnce();
    expect(rootStyle.visibility).toBe("hidden");
  });

  it("keeps a page from asking to stay only while it reloads itself", () => {
    subject.armReloadOnRestore();
    const askToStay = vi.fn((event: Event) => event.preventDefault());
    win.addEventListener("beforeunload", askToStay);

    win.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    expect(askToStay).toHaveBeenCalledOnce();

    win.dispatchEvent(pageshow(true));
    const unload = new Event("beforeunload", { cancelable: true });
    win.dispatchEvent(unload);
    expect(askToStay).toHaveBeenCalledOnce();
    expect(unload.defaultPrevented).toBe(false);
  });
});
