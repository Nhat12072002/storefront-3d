import { afterEach, describe, expect, it, vi } from "vitest";

import { parseDimensions } from "@/components/three/models/dimensions";
import { geometryPlan } from "@/components/three/models/geometry-plans";
import { buildLantern, lanternGeometryKey, lanternSteps } from "@/components/three/models/portable-speaker/lantern";
import { portableSize } from "@/components/three/models/portable-speaker/layout";
import { completeSteps, type GeometryPlanEntry } from "@/components/three/models/shared/geometry-prebuild";
import { computeSoundbarLayout, soundbarLayoutKey } from "@/components/three/models/soundbar/layout";
import { computeTurntableLayout, turntableLayoutKey } from "@/components/three/models/turntable/layout";
import { buildTonearmGroups, tonearmGroupSteps } from "@/components/three/models/turntable/tonearm";
import type { TextureRequest } from "@/components/three/materials/texture-protocol";

import { buildModelDescriptor } from "../../prisma/seed-data/build/model-descriptor";
import { HIFI } from "../../prisma/seed-data/products/hifi";
import { SPEAKERS } from "../../prisma/seed-data/products/speakers";

/**
 * Geometry built ahead of a model, one piece per idle task, taken by the model's components under
 * the keys they would build it with; and the preparation that ProductModel waits for.
 */

class Piece {
  disposed = 0;
  dispose() {
    this.disposed += 1;
  }
}

function entry(key: string, built: string[] = [], value: () => unknown = () => new Piece()): GeometryPlanEntry {
  return {
    key,
    build: () => {
      built.push(key);
      return value();
    },
  };
}

/** A stepped entry: one step per yield, then a Piece; `trace` records each step as it runs. */
function steppedEntry(key: string, stepCount: number, trace: string[] = []): GeometryPlanEntry {
  return {
    key,
    steps: function* () {
      for (let step = 1; step <= stepCount; step += 1) {
        trace.push(`${key}#${step}`);
        if (step < stepCount) yield;
      }
      return new Piece();
    },
  };
}

/** What a plan entry builds, whether in one go or in steps. */
function buildPlanned(planned: GeometryPlanEntry): unknown {
  return "build" in planned ? planned.build() : completeSteps(planned.steps());
}

/** Fresh module state: the prebuilt store and its queue are page-lifetime. */
async function loadPrebuild() {
  vi.resetModules();
  return import("@/components/three/models/shared/geometry-prebuild");
}

/** A `scheduler.postTask` that keeps the tasks for the test to run one at a time. */
function stubScheduler() {
  const tasks: Array<() => void> = [];
  const postTask = vi.fn((task: () => void, options: { priority: string }) => {
    void options;
    tasks.push(task);
    return Promise.resolve();
  });
  vi.stubGlobal("scheduler", { postTask });
  return {
    tasks,
    postTask,
    runOne: () => tasks.shift()?.(),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.doUnmock("@/components/three/models/geometry-plans");
});

describe("prebuildGeometry", () => {
  it("builds one entry per background task, and schedules the next only when one is done", async () => {
    const { tasks, postTask, runOne } = stubScheduler();
    const { prebuildGeometry } = await loadPrebuild();
    const built: string[] = [];
    let isDone = false;
    void prebuildGeometry(["a", "b", "c"].map((key) => entry(key, built))).then(() => {
      isDone = true;
    });

    expect(tasks).toHaveLength(1);
    expect(built).toEqual([]);
    runOne();
    expect(built).toEqual(["a"]);
    expect(tasks).toHaveLength(1);
    runOne();
    expect(built).toEqual(["a", "b"]);
    runOne();
    expect(built).toEqual(["a", "b", "c"]);
    expect(tasks).toHaveLength(0);
    await vi.waitFor(() => expect(isDone).toBe(true));
    expect(postTask).toHaveBeenCalledTimes(3);
    expect(postTask.mock.calls.every(([, options]) => options.priority === "background")).toBe(true);
  });

  it("falls back to idle callbacks that run within 500 ms", async () => {
    const callbacks: Array<() => void> = [];
    const requestIdleCallback = vi.fn((callback: () => void, options: { timeout: number }) => {
      void options;
      callbacks.push(callback);
      return callbacks.length;
    });
    vi.stubGlobal("requestIdleCallback", requestIdleCallback);
    const { prebuildGeometry, peekPrebuilt } = await loadPrebuild();

    const done = prebuildGeometry([entry("a")]);
    callbacks.shift()?.();
    await done;

    expect(requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 500 });
    expect(peekPrebuilt("a")).toBeInstanceOf(Piece);
  });

  it("leaves a piece in place when it is read or held, for every mount of its key", async () => {
    const { prebuildGeometry, peekPrebuilt, holdPrebuilt } = await loadPrebuild();
    await prebuildGeometry([entry("a")]);

    const piece = peekPrebuilt<Piece>("a");
    expect(piece).toBeInstanceOf(Piece);
    expect(peekPrebuilt("a")).toBe(piece);
    holdPrebuilt("a", piece);
    expect(peekPrebuilt("a")).toBe(piece);
  });

  it("disposes a piece nobody takes within 30 seconds, records member by member", async () => {
    vi.useFakeTimers();
    const { prebuildGeometry, peekPrebuilt, PREBUILT_TTL_MS } = await loadPrebuild();
    const single = new Piece();
    const record = { walls: new Piece(), top: new Piece() };
    const done = prebuildGeometry([entry("single", [], () => single), entry("record", [], () => record)]);
    await vi.advanceTimersByTimeAsync(10);
    await done;

    await vi.advanceTimersByTimeAsync(PREBUILT_TTL_MS - 100);
    expect(single.disposed).toBe(0);
    await vi.advanceTimersByTimeAsync(100);
    expect([single.disposed, record.walls.disposed, record.top.disposed]).toEqual([1, 1, 1]);
    expect(peekPrebuilt("single")).toBeUndefined();
    expect(peekPrebuilt("record")).toBeUndefined();
  });

  it("never disposes a piece a mounted component holds", async () => {
    vi.useFakeTimers();
    const { prebuildGeometry, peekPrebuilt, holdPrebuilt, PREBUILT_TTL_MS } = await loadPrebuild();
    const done = prebuildGeometry([entry("a")]);
    await vi.advanceTimersByTimeAsync(1);
    await done;

    const piece = peekPrebuilt<Piece>("a") as Piece;
    holdPrebuilt("a", piece);
    await vi.advanceTimersByTimeAsync(PREBUILT_TTL_MS * 2);

    expect(piece.disposed).toBe(0);
    expect(peekPrebuilt("a")).toBe(piece);
  });

  it("shares a piece between mounts and disposes it 30 seconds after the last lets go", async () => {
    vi.useFakeTimers();
    const { prebuildGeometry, peekPrebuilt, holdPrebuilt, isGeometryAvailable, PREBUILT_TTL_MS } = await loadPrebuild();
    const built: string[] = [];
    const done = prebuildGeometry([entry("a", built)]);
    await vi.advanceTimersByTimeAsync(1);
    await done;

    // The product page's live view and its Anatomy: two stages of one model.
    const piece = peekPrebuilt<Piece>("a") as Piece;
    const releaseViewer = holdPrebuilt("a", piece);
    await prebuildGeometry([entry("a", built)]);
    expect(peekPrebuilt("a")).toBe(piece);
    const releaseAnatomy = holdPrebuilt("a", piece);
    expect(built).toEqual(["a"]);

    releaseViewer();
    releaseViewer();
    await vi.advanceTimersByTimeAsync(PREBUILT_TTL_MS * 2);
    expect(piece.disposed).toBe(0);

    releaseAnatomy();
    await vi.advanceTimersByTimeAsync(PREBUILT_TTL_MS - 100);
    expect([piece.disposed, isGeometryAvailable("a")]).toEqual([0, true]);
    await vi.advanceTimersByTimeAsync(100);
    expect([piece.disposed, isGeometryAvailable("a")]).toEqual([1, false]);
    expect(peekPrebuilt("a")).toBeUndefined();
  });

  it("hands a piece back to a stage that mounts again within 30 seconds", async () => {
    vi.useFakeTimers();
    const { prebuildGeometry, peekPrebuilt, holdPrebuilt, PREBUILT_TTL_MS } = await loadPrebuild();
    const done = prebuildGeometry([entry("a")]);
    await vi.advanceTimersByTimeAsync(1);
    await done;

    const piece = peekPrebuilt<Piece>("a") as Piece;
    holdPrebuilt("a", piece)();
    await vi.advanceTimersByTimeAsync(PREBUILT_TTL_MS - 100);
    const release = holdPrebuilt("a", peekPrebuilt("a"));
    await vi.advanceTimersByTimeAsync(PREBUILT_TTL_MS * 2);
    expect(piece.disposed).toBe(0);

    release();
    await vi.advanceTimersByTimeAsync(PREBUILT_TTL_MS);
    expect(piece.disposed).toBe(1);
  });

  it("disposes a piece a component built itself when that component lets go", async () => {
    const { prebuildGeometry, peekPrebuilt, holdPrebuilt } = await loadPrebuild();
    await prebuildGeometry([entry("a")]);
    const own = new Piece();

    const release = holdPrebuilt("a", own);
    release();
    release();

    expect(own.disposed).toBe(1);
    expect((peekPrebuilt("a") as Piece).disposed).toBe(0);
  });

  it("skips keys a component holds a piece of its own for, and builds them once it lets go", async () => {
    const { prebuildGeometry, holdPrebuilt, isGeometryAvailable } = await loadPrebuild();
    const built: string[] = [];
    const release = holdPrebuilt("a", new Piece());

    await prebuildGeometry([entry("a", built)]);
    expect(built).toEqual([]);
    expect(isGeometryAvailable("a")).toBe(true);

    release();
    expect(isGeometryAvailable("a")).toBe(false);
    await prebuildGeometry([entry("a", built)]);
    expect(built).toEqual(["a"]);
  });

  it("builds a key two plans share once, and resolves both", async () => {
    const { prebuildGeometry } = await loadPrebuild();
    const built: string[] = [];

    await Promise.all([prebuildGeometry([entry("a", built), entry("b", built)]), prebuildGeometry([entry("a", built)])]);
    await prebuildGeometry([entry("a", built)]);

    expect(built).toEqual(["a", "b"]);
  });

  it("leaves an entry that throws to its component and still resolves", async () => {
    const { prebuildGeometry, peekPrebuilt } = await loadPrebuild();
    const broken: GeometryPlanEntry = {
      key: "broken",
      build: () => {
        throw new Error("bad profile");
      },
    };

    await expect(prebuildGeometry([broken, entry("a")])).resolves.toBeUndefined();
    expect(peekPrebuilt("broken")).toBeUndefined();
    expect(peekPrebuilt("a")).toBeInstanceOf(Piece);
  });

  it("runs a stepped entry one step per task, before the next entry, and keeps what it returns", async () => {
    const { tasks, runOne } = stubScheduler();
    const { prebuildGeometry, peekPrebuilt } = await loadPrebuild();
    const trace: string[] = [];
    let isDone = false;
    void prebuildGeometry([steppedEntry("arm", 3, trace), entry("b", trace)]).then(() => {
      isDone = true;
    });

    runOne();
    expect(trace).toEqual(["arm#1"]);
    expect(peekPrebuilt("arm")).toBeUndefined();
    runOne();
    runOne();
    expect(trace).toEqual(["arm#1", "arm#2", "arm#3"]);
    expect(peekPrebuilt("arm")).toBeInstanceOf(Piece);
    runOne();
    expect(trace).toEqual(["arm#1", "arm#2", "arm#3", "b"]);
    expect(tasks).toHaveLength(0);
    await vi.waitFor(() => expect(isDone).toBe(true));
  });

  it("drops a stepped build half way once a mounted component holds its key", async () => {
    const { runOne } = stubScheduler();
    const { prebuildGeometry, peekPrebuilt, holdPrebuilt } = await loadPrebuild();
    const trace: string[] = [];
    const done = prebuildGeometry([steppedEntry("arm", 3, trace)]);

    runOne();
    holdPrebuilt("arm", new Piece());
    runOne();
    await done;

    expect(trace).toEqual(["arm#1"]);
    expect(peekPrebuilt("arm")).toBeUndefined();
  });

  it("leaves a stepped entry whose step throws to its component and still resolves", async () => {
    const { prebuildGeometry, peekPrebuilt } = await loadPrebuild();
    const broken: GeometryPlanEntry = {
      key: "broken",
      steps: function* () {
        throw new Error("bad sweep");
      },
    };

    await expect(prebuildGeometry([broken, entry("a")])).resolves.toBeUndefined();
    expect(peekPrebuilt("broken")).toBeUndefined();
    expect(peekPrebuilt("a")).toBeInstanceOf(Piece);
  });

  it("completes a stepped build in one go for a component that found nothing prebuilt", () => {
    const trace: string[] = [];
    const planned = steppedEntry("arm", 3, trace);
    if (!("steps" in planned)) throw new Error("Not stepped");

    expect(completeSteps(planned.steps())).toBeInstanceOf(Piece);
    expect(trace).toEqual(["arm#1", "arm#2", "arm#3"]);
  });
});

const tt1 = HIFI.find((product) => product.slug === "okuri-tt1");
const ttd = HIFI.find((product) => product.slug === "okuri-ttd");
if (!tt1 || !ttd) throw new Error("The seeded turntables are missing");
const TT1 = buildModelDescriptor(tt1);
const TTD = buildModelDescriptor(ttd);
const TT1_SIZE = parseDimensions(tt1.dimensions);

function turntableKeyBase(descriptor: typeof TT1, dimensions: string) {
  if (descriptor.family !== "turntable") throw new Error("Not a turntable");
  return turntableLayoutKey(computeTurntableLayout(descriptor.params, parseDimensions(dimensions)));
}

describe("the turntable's geometry plan", () => {
  it("uses the keys the TT-1's components build with", () => {
    const base = turntableKeyBase(TT1, tt1.dimensions);
    expect(geometryPlan(TT1, TT1_SIZE, "walnut").map((planned) => planned.key)).toEqual([
      `${base}:tonearm`,
      `${base}:platter`,
      `${base}:plinth:true`,
      `${base}:controls`,
      `${base}:belt`,
    ]);
  });

  it("plans the plinth without grain for a lacquered body", () => {
    const base = turntableKeyBase(TT1, tt1.dimensions);
    expect(geometryPlan(TT1, TT1_SIZE, "black").map((planned) => planned.key)).toContain(`${base}:plinth:false`);
  });

  it("plans the lid of a deck with a dust cover, and no belt for a direct drive", () => {
    const base = turntableKeyBase(TTD, ttd.dimensions);
    const keys = geometryPlan(TTD, parseDimensions(ttd.dimensions), null).map((planned) => planned.key);
    expect(keys.some((key) => key.startsWith(`${base}:lid:`))).toBe(TTD.family === "turntable" && TTD.params.dustCover);
    expect(keys).not.toContain(`${base}:belt`);
  });

  it("builds what the components' hooks hold: a disposable, or a record of disposables", () => {
    for (const planned of [...geometryPlan(TT1, TT1_SIZE, "walnut"), ...geometryPlan(TTD, parseDimensions(ttd.dimensions), null)]) {
      const value = buildPlanned(planned) as Record<string, unknown> & { dispose?: () => void };
      if (typeof value.dispose === "function") {
        value.dispose();
        continue;
      }
      for (const [name, member] of Object.entries(value)) {
        expect(typeof (member as { dispose?: unknown }).dispose, `${planned.key} ${name}`).toBe("function");
        (member as { dispose(): void }).dispose();
      }
    }
  });
});

describe("the tonearm, built in steps", () => {
  const layouts = [TT1, TTD].map((descriptor, index) => {
    if (descriptor.family !== "turntable") throw new Error("Not a turntable");
    return computeTurntableLayout(descriptor.params, parseDimensions([tt1, ttd][index].dimensions));
  });

  it("is planned in steps", () => {
    const arm = geometryPlan(TT1, TT1_SIZE, "walnut")[0];
    expect("steps" in arm).toBe(true);
  });

  it.each(layouts.map((layout, index) => [["TT-1", "TT-D"][index], layout] as const))(
    "builds the %s's arm in several steps, the same geometry as in one go",
    (_name, layout) => {
      const whole = buildTonearmGroups(layout);
      const steps = tonearmGroupSteps(layout);
      let count = 1;
      let result = steps.next();
      while (!result.done) {
        count += 1;
        result = steps.next();
      }
      const stepped = result.value;

      expect(count).toBeGreaterThanOrEqual(5);
      for (const slot of ["accent", "black", "steel", "detail", "rubber"] as const) {
        const a = whole.get(slot);
        const b = stepped.get(slot);
        expect(Boolean(b), slot).toBe(Boolean(a));
        if (!a || !b) continue;
        expect(Array.from(b.getAttribute("position").array), slot).toEqual(Array.from(a.getAttribute("position").array));
        expect(Array.from(b.getIndex()?.array ?? []), slot).toEqual(Array.from(a.getIndex()?.array ?? []));
      }
      whole.dispose();
      stepped.dispose();
    },
  );
});

describe("the soundbar's geometry plan", () => {
  const line = SPEAKERS.find((product) => product.slug === "nordhavn-line");
  if (!line) throw new Error("The seeded soundbar is missing");
  const LINE = buildModelDescriptor(line);
  const LINE_SIZE = parseDimensions(line.dimensions);

  it("plans the record soundbar.tsx builds, under its key", () => {
    if (LINE.family !== "soundbar") throw new Error("Not a soundbar");
    const plan = geometryPlan(LINE, LINE_SIZE, null);
    expect(plan.map((planned) => planned.key)).toEqual([soundbarLayoutKey(computeSoundbarLayout(LINE.params, LINE_SIZE))]);

    const record = buildPlanned(plan[0]) as Record<string, { dispose?: () => void }>;
    expect(Object.keys(record)).toEqual(expect.arrayContaining(["body", "wrap", "feet"]));
    for (const [name, member] of Object.entries(record)) {
      expect(typeof member.dispose, name).toBe("function");
      member.dispose?.();
    }
  });
});

describe("the Calder Lantern's geometry plan", () => {
  const product = SPEAKERS.find((candidate) => candidate.slug === "calder-lantern");
  const can = SPEAKERS.find((candidate) => candidate.slug === "calder-can");
  if (!product || !can) throw new Error("The seeded portable speakers are missing");
  const LANTERN = buildModelDescriptor(product);
  const SIZE = parseDimensions(product.dimensions);
  if (LANTERN.family !== "portable-speaker") throw new Error("Not a portable speaker");
  const size = portableSize(LANTERN.params.shape, SIZE);

  it("plans the record lantern.tsx builds, under its key, in steps; other shapes plan nothing", () => {
    if (LANTERN.family !== "portable-speaker") throw new Error("Not a portable speaker");
    const plan = geometryPlan(LANTERN, SIZE, null);

    expect(plan.map((planned) => planned.key)).toEqual([lanternGeometryKey(size, LANTERN.params.strap)]);
    expect("steps" in plan[0]).toBe(true);
    expect(geometryPlan(buildModelDescriptor(can), parseDimensions(can.dimensions), null)).toEqual([]);
  });

  it("builds the same geometry in steps as in one go, in short steps", () => {
    const whole = buildLantern(size) as unknown as Record<string, { getAttribute(name: string): { array: ArrayLike<number> }; getIndex(): { array: ArrayLike<number> } | null; dispose(): void }>;
    const steps = lanternSteps(size);
    let count = 1;
    let result = steps.next();
    while (!result.done) {
      count += 1;
      result = steps.next();
    }
    const stepped = result.value as unknown as typeof whole;

    expect(count).toBeGreaterThanOrEqual(8);
    expect(Object.keys(stepped)).toEqual(Object.keys(whole));
    for (const [name, geometry] of Object.entries(whole)) {
      for (const attribute of ["position", "normal", "uv"]) {
        expect(Array.from(stepped[name].getAttribute(attribute).array), `${name} ${attribute}`).toEqual(Array.from(geometry.getAttribute(attribute).array));
      }
      expect(Array.from(stepped[name].getIndex()?.array ?? []), name).toEqual(Array.from(geometry.getIndex()?.array ?? []));
      geometry.dispose();
      stepped[name].dispose();
    }
  });
});

/** A texture worker that answers at once without pixels, so preparing a model only waits for its geometry. */
class SilentWorker extends EventTarget {
  postMessage(request: TextureRequest) {
    setTimeout(() => this.dispatchEvent(new MessageEvent("message", { data: { id: request.id, done: true } })), 0);
  }

  terminate() {}
}

async function loadPrepare() {
  vi.resetModules();
  vi.stubGlobal("Worker", SilentWorker);
  const prepare = await import("@/components/three/models/prepare-model");
  const prebuild = await import("@/components/three/models/shared/geometry-prebuild");
  return { ...prepare, ...prebuild };
}

/**
 * Waits for `promise` under fake timeouts: runs the timers it waits on (the worker's answers, the
 * prebuild's tasks) and lets the module loads in between finish.
 */
async function settle(promise: Promise<unknown>): Promise<void> {
  let isSettled = false;
  void promise.then(() => {
    isSettled = true;
  });
  for (let round = 0; round < 2_000 && !isSettled; round += 1) {
    await vi.advanceTimersByTimeAsync(5);
    await new Promise((resolve) => setImmediate(resolve));
  }
  await promise;
}

/** What a mounted model does: hold every piece of its plan, as its components would. */
function mountPieces(keys: readonly string[], peek: (key: string) => unknown, hold: (key: string, value: unknown) => () => void) {
  const releases = keys.map((key) => hold(key, peek(key) ?? new Piece()));
  return () => releases.forEach((release) => release());
}

describe("prepareModel", () => {
  const keys = () => geometryPlan(TT1, TT1_SIZE, "walnut").map((planned) => planned.key);

  it("returns one promise per model, colourway and size, and marks it fulfilled", async () => {
    const { prepareModel, peekPrebuilt } = await loadPrepare();
    const promise = prepareModel(TT1, "walnut", tt1.dimensions);

    expect(prepareModel(TT1, "walnut", TT1_SIZE)).toBe(promise);
    expect(prepareModel(TT1, "black", TT1_SIZE)).not.toBe(promise);
    await promise;

    expect((promise as { status?: string }).status).toBe("fulfilled");
    for (const key of keys()) expect(peekPrebuilt(key), key).toBeDefined();
  });

  it("keeps the promise while a mounted model or its pieces last, then prepares again for the next mount", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { prepareModel, holdPreparedModel, peekPrebuilt, holdPrebuilt, PREBUILT_TTL_MS } = await loadPrepare();
    const first = prepareModel(TT1, "walnut", TT1_SIZE);
    await settle(first);

    const release = holdPreparedModel(first);
    const unmountPieces = mountPieces(keys(), peekPrebuilt, holdPrebuilt);
    expect(prepareModel(TT1, "walnut", TT1_SIZE)).toBe(first);

    unmountPieces();
    release();
    // A stage that mounts again soon finds its pieces where it left them.
    expect(prepareModel(TT1, "walnut", TT1_SIZE)).toBe(first);
    await vi.advanceTimersByTimeAsync(PREBUILT_TTL_MS);
    const second = prepareModel(TT1, "walnut", TT1_SIZE);
    expect(second).not.toBe(first);
    await settle(second);
    for (const key of keys()) expect(peekPrebuilt(key), key).toBeDefined();
  });

  it("never hands a mounted model a new promise, even if its pieces expired", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { prepareModel, holdPreparedModel, peekPrebuilt, PREBUILT_TTL_MS } = await loadPrepare();
    const first = prepareModel(TT1, "walnut", TT1_SIZE);
    await settle(first);
    holdPreparedModel(first);

    await vi.advanceTimersByTimeAsync(PREBUILT_TTL_MS);

    for (const key of keys()) expect(peekPrebuilt(key), key).toBeUndefined();
    expect(prepareModel(TT1, "walnut", TT1_SIZE)).toBe(first);
  });

  it("prepares a second stage of a shown model at once: it shares the pieces the first one holds", async () => {
    const { prepareModel, prebuildGeometry, peekPrebuilt, holdPrebuilt, isGeometryAvailable } = await loadPrepare();
    await prepareModel(TT1, "walnut", TT1_SIZE);
    const shown = keys().map((key) => peekPrebuilt(key));
    mountPieces(keys(), peekPrebuilt, holdPrebuilt);

    // Another stage (or a colour change back) plans the same keys: nothing to build, the same pieces.
    const built: string[] = [];
    await prebuildGeometry(keys().map((key) => entry(key, built)));

    expect(built).toEqual([]);
    expect(keys().map((key) => peekPrebuilt(key))).toEqual(shown);
    expect(keys().every((key) => isGeometryAvailable(key))).toBe(true);
  });

  it("rebuilds only what a colour change reshapes, not the pieces the model shows", async () => {
    const { prepareModel, peekPrebuilt, holdPrebuilt } = await loadPrepare();
    await prepareModel(TT1, "walnut", TT1_SIZE);
    const shown = keys().map((key) => peekPrebuilt(key));
    mountPieces(keys(), peekPrebuilt, holdPrebuilt);

    await prepareModel(TT1, "black", TT1_SIZE);

    const base = turntableKeyBase(TT1, tt1.dimensions);
    expect(peekPrebuilt(`${base}:plinth:false`)).toBeDefined();
    expect(keys().map((key) => peekPrebuilt(key))).toEqual(shown);
  });

  it("resolves, and leaves the model to build as it mounts, when preparing fails", async () => {
    vi.doMock("@/components/three/models/geometry-plans", () => ({
      geometryPlan: () => {
        throw new Error("broken plan");
      },
    }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { prepareModel } = await loadPrepare();

    await expect(prepareModel(TT1, "walnut", TT1_SIZE)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("[prepare]"), expect.any(Error));
  });
});
