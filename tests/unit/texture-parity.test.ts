import { createHash } from "node:crypto";

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { answerTextureRequest, type TextureReply, type TextureRequest } from "@/components/three/materials/texture-protocol";
import type { TexturePixels } from "@/components/three/materials/texture-recipe";
import { WORKER_RECIPES } from "@/components/three/materials/texture-registry";

import fixture from "./fixtures/texture-hashes.json";

/**
 * Moving the texture recipes into a worker must not change a single pixel: the stills, the live
 * stages and the image pipeline all draw with them. The fixture holds the SHA-256 of every
 * recipe's output, recorded from the code before the recipes moved into worker-safe modules; the
 * worker, the main-thread fallback and the texture cache must all hand over exactly those bytes.
 */

type Fingerprint = { width: number; height: number; sha256: string };
const EXPECTED = fixture as Record<string, Fingerprint>;

function fingerprint({ data, width, height }: TexturePixels): Fingerprint {
  return { width, height, sha256: createHash("sha256").update(data).digest("hex") };
}

/** Small recipes, for the paths that only need a few textures to prove the hand-over. */
const CHEAP_KEYS = ["fabric-normal", "turntable-record-orm", "turntable-record-normal"];

describe("worker recipes", () => {
  it("are the recipes the fixture was recorded from", () => {
    expect(Object.keys(WORKER_RECIPES).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it("build exactly the pixels recorded before the worker split", () => {
    for (const [key, recipe] of Object.entries(WORKER_RECIPES)) {
      expect(fingerprint(recipe.create()), key).toEqual(EXPECTED[key]);
    }
  });
});

describe("the worker's handler", () => {
  const replies: Array<{ reply: TextureReply; transfer: Transferable[] }> = [];

  beforeAll(() => {
    const request: TextureRequest = { id: 7, keys: [...Object.keys(WORKER_RECIPES), "no-such-recipe", "constructor"] };
    answerTextureRequest(request, (reply, transfer) => replies.push({ reply, transfer }));
  });

  it("answers every recipe with the main thread's pixels, transferring its buffer", () => {
    for (const key of Object.keys(WORKER_RECIPES)) {
      const answer = replies.find(({ reply }) => "key" in reply && reply.key === key);
      if (!answer || !("data" in answer.reply)) throw new Error(`no pixels for ${key}`);
      expect(fingerprint(answer.reply), key).toEqual(EXPECTED[key]);
      expect(answer.reply.id).toBe(7);
      expect(answer.transfer).toEqual([answer.reply.data.buffer]);
    }
  });

  it("answers a key it has no recipe for with an error, never an inherited property", () => {
    for (const key of ["no-such-recipe", "constructor"]) {
      const answer = replies.find(({ reply }) => "key" in reply && reply.key === key);
      expect(answer?.reply).toEqual({ id: 7, key, error: `No worker recipe "${key}"` });
    }
  });

  it("says the request is done last", () => {
    expect(replies.at(-1)).toEqual({ reply: { id: 7, done: true }, transfer: [] });
  });
});

/**
 * A stand-in for the browser's module worker: it runs the worker's own handler a task later and
 * posts the replies back as message events, as the real one does across threads.
 */
class InProcessWorker extends EventTarget {
  static started = 0;
  isTerminated = false;

  constructor() {
    super();
    InProcessWorker.started += 1;
  }

  postMessage(request: TextureRequest) {
    setTimeout(() => {
      answerTextureRequest(request, (reply) => {
        if (!this.isTerminated) this.dispatchEvent(new MessageEvent("message", { data: reply }));
      });
    }, 0);
  }

  terminate() {
    this.isTerminated = true;
  }
}

/** A worker whose script never loads: the browser reports an error event instead of replies. */
class UnloadableWorker extends EventTarget {
  postMessage() {
    setTimeout(() => this.dispatchEvent(new Event("error", { cancelable: true })), 0);
  }

  terminate() {}
}

/** Fresh module state for each case: the prewarm queue and the texture cache are page-lifetime. */
async function loadTextureModules() {
  vi.resetModules();
  const prewarm = await import("@/components/three/materials/texture-prewarm");
  const cache = await import("@/components/three/materials/texture-cache");
  const registry = await import("@/components/three/materials/texture-registry");
  return { ...prewarm, ...cache, ...registry };
}

function mainThreadWarnings(warn: { mock: { calls: unknown[][] } }): string[] {
  return warn.mock.calls.map((call) => String(call[0])).filter((line) => line.startsWith("[textures] built on the main thread"));
}

describe("prewarming", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
    InProcessWorker.started = 0;
  });

  it("primes the worker's pixels, and the texture cache wraps them without running the recipe", async () => {
    vi.stubGlobal("Worker", InProcessWorker);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { prewarmTextures, getTexture, workerRecipe } = await loadTextureModules();

    await prewarmTextures(CHEAP_KEYS);

    for (const key of CHEAP_KEYS) {
      const recipe = workerRecipe(key);
      if (!recipe) throw new Error(key);
      const create = vi.spyOn(recipe, "create");
      const texture = getTexture(recipe);
      const { data, width, height } = texture.image as TexturePixels;
      expect(fingerprint({ data, width, height }), key).toEqual(EXPECTED[key]);
      expect(create).not.toHaveBeenCalled();
    }
    expect(InProcessWorker.started).toBe(1);
    expect(mainThreadWarnings(warn)).toEqual([]);
  });

  it("asks the worker once for a key two plans share", async () => {
    vi.stubGlobal("Worker", InProcessWorker);
    const posted = vi.spyOn(InProcessWorker.prototype, "postMessage");
    const { prewarmTextures } = await loadTextureModules();

    await Promise.all([prewarmTextures(["fabric-normal", "turntable-record-orm"]), prewarmTextures(["fabric-normal"])]);
    await prewarmTextures(["fabric-normal"]);

    expect(posted.mock.calls.map(([request]) => request.keys)).toEqual([["fabric-normal", "turntable-record-orm"]]);
  });

  it("builds on the main thread, with the same pixels, when the worker is blocked", async () => {
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          throw new Error("blocked by the content security policy");
        }
      },
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { prewarmTextures, takePrimed } = await loadTextureModules();

    await expect(prewarmTextures(CHEAP_KEYS)).resolves.toBeUndefined();

    for (const key of CHEAP_KEYS) {
      const pixels = takePrimed(key);
      if (!pixels) throw new Error(`nothing primed for ${key}`);
      expect(fingerprint(pixels), key).toEqual(EXPECTED[key]);
    }
    expect(mainThreadWarnings(warn)).toEqual(
      CHEAP_KEYS.map(
        (key) =>
          `[textures] built on the main thread: ${key}, the texture worker is unavailable (it could not start: blocked by the content security policy)`,
      ),
    );
  });

  it("builds on the main thread when the page has no workers at all", async () => {
    vi.stubGlobal("Worker", undefined);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { prewarmTextures, takePrimed } = await loadTextureModules();

    await prewarmTextures(["fabric-normal"]);

    expect(fingerprint(takePrimed("fabric-normal") as TexturePixels)).toEqual(EXPECTED["fabric-normal"]);
  });

  it("builds what a worker that fails to load still owed, and everything asked later, on the main thread", async () => {
    vi.stubGlobal("Worker", UnloadableWorker);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { prewarmTextures, takePrimed } = await loadTextureModules();

    await prewarmTextures(["fabric-normal"]);
    await prewarmTextures(["turntable-record-orm"]);

    expect(fingerprint(takePrimed("fabric-normal") as TexturePixels)).toEqual(EXPECTED["fabric-normal"]);
    expect(fingerprint(takePrimed("turntable-record-orm") as TexturePixels)).toEqual(EXPECTED["turntable-record-orm"]);
    expect(mainThreadWarnings(warn)).toEqual([
      "[textures] built on the main thread: fabric-normal, the texture worker is unavailable (it failed to load or run)",
      "[textures] built on the main thread: turntable-record-orm, the texture worker is unavailable (it failed to load or run)",
    ]);
  });

  it("stops waiting after eight seconds, and a late texture still arrives for the cache", async () => {
    vi.useFakeTimers();
    let answer: (() => void) | null = null;
    vi.stubGlobal(
      "Worker",
      class extends InProcessWorker {
        postMessage(request: TextureRequest) {
          answer = () => super.postMessage(request);
        }
      },
    );
    const { prewarmTextures, takePrimed } = await loadTextureModules();
    let isResolved = false;
    void prewarmTextures(["fabric-normal"]).then(() => {
      isResolved = true;
    });

    await vi.advanceTimersByTimeAsync(7_999);
    expect(isResolved).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(isResolved).toBe(true);

    (answer as (() => void) | null)?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(fingerprint(takePrimed("fabric-normal") as TexturePixels)).toEqual(EXPECTED["fabric-normal"]);
  });

  it("ends an idle worker after 30 seconds and starts a new one for the next request", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", InProcessWorker);
    const terminate = vi.spyOn(InProcessWorker.prototype, "terminate");
    const { prewarmTextures } = await loadTextureModules();

    const first = prewarmTextures(["turntable-record-orm"]);
    await vi.advanceTimersByTimeAsync(1);
    await first;
    await vi.advanceTimersByTimeAsync(29_000);
    expect(terminate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(terminate).toHaveBeenCalledTimes(1);

    const second = prewarmTextures(["turntable-record-normal"]);
    await vi.advanceTimersByTimeAsync(1);
    await second;
    expect(InProcessWorker.started).toBe(2);
  });
});

describe("the texture cache", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("builds a worker recipe nothing prewarmed itself, and says so once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { getTexture, workerRecipe } = await loadTextureModules();
    const recipe = workerRecipe("turntable-record-orm");
    if (!recipe) throw new Error("missing recipe");

    const texture = getTexture(recipe);
    expect(getTexture(recipe)).toBe(texture);

    const { data, width, height } = texture.image as TexturePixels;
    expect(fingerprint({ data, width, height })).toEqual(EXPECTED["turntable-record-orm"]);
    expect(mainThreadWarnings(warn)).toEqual([
      "[textures] built on the main thread: turntable-record-orm, no texture plan prewarmed it (texture-plan.ts)",
    ]);
  });

  it("builds recipes the worker does not serve without a warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { getTexture } = await loadTextureModules();

    getTexture({ key: "meter-face-like", tileMetres: 1, create: () => ({ data: new Uint8Array(4), width: 1, height: 1 }) });

    expect(mainThreadWarnings(warn)).toEqual([]);
  });
});
