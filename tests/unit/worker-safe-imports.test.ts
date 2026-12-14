import { afterEach, describe, expect, it, vi } from "vitest";

import type { TextureReply, TextureRequest } from "@/components/three/materials/texture-protocol";

/**
 * The texture worker must load without three.js, React Three Fiber or React: in a worker they
 * would bloat its chunk or fail outright (no DOM). Here each of them throws as soon as anything
 * imports it, and the worker's modules still load and work. eslint.config.mjs holds the same
 * modules to it as they are written; this proves it for what they import in turn.
 */
vi.mock("three", () => {
  throw new Error("three in worker");
});
vi.mock("@react-three/fiber", () => {
  throw new Error("@react-three/fiber in worker");
});
vi.mock("react", () => {
  throw new Error("react in worker");
});

const WORKER_SAFE_MODULES = {
  noise: () => import("@/components/three/materials/noise"),
  "texture-fields": () => import("@/components/three/materials/texture-fields"),
  "texture-recipe": () => import("@/components/three/materials/texture-recipe"),
  "procedural-textures": () => import("@/components/three/materials/procedural-textures"),
  "turntable-textures": () => import("@/components/three/materials/turntable-textures"),
  "headphone-stand-textures": () => import("@/components/three/materials/headphone-stand-textures"),
  "soundbar-textures": () => import("@/components/three/materials/soundbar-textures"),
  "portable-speaker-textures": () => import("@/components/three/materials/portable-speaker-textures"),
  "texture-registry": () => import("@/components/three/materials/texture-registry"),
  "texture-protocol": () => import("@/components/three/materials/texture-protocol"),
};

describe("worker-safe modules", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(Object.entries(WORKER_SAFE_MODULES))("%s imports without three.js, React Three Fiber or React", async (_name, load) => {
    await expect(load()).resolves.toBeDefined();
  });

  it("include every recipe the registry serves, and nothing else", async () => {
    const { WORKER_RECIPES } = await import("@/components/three/materials/texture-registry");
    const modules = await Promise.all([
      import("@/components/three/materials/procedural-textures"),
      import("@/components/three/materials/turntable-textures"),
      import("@/components/three/materials/headphone-stand-textures"),
      import("@/components/three/materials/soundbar-textures"),
      import("@/components/three/materials/portable-speaker-textures"),
    ]);
    const exported = modules.flatMap((module) => Object.values(module)).filter((value) => typeof value === "object" && value !== null && "create" in value);
    expect(Object.values(WORKER_RECIPES).sort((a, b) => a.key.localeCompare(b.key))).toEqual(
      exported.sort((a, b) => (a as { key: string }).key.localeCompare((b as { key: string }).key)),
    );
  });

  it("run the worker's entry in a worker scope and answer a request", async () => {
    const replies: TextureReply[] = [];
    const scope = Object.assign(new EventTarget(), { postMessage: (reply: TextureReply) => replies.push(reply) });
    vi.stubGlobal("self", scope);

    await import("@/components/three/materials/texture-worker");
    const request: TextureRequest = { id: 3, keys: ["turntable-record-orm"] };
    scope.dispatchEvent(new MessageEvent("message", { data: request }));

    expect(replies.map((reply) => ("data" in reply ? { ...reply, data: reply.data.length } : reply))).toEqual([
      { id: 3, key: "turntable-record-orm", width: 4, height: 1024, data: 4 * 1024 * 4 },
      { id: 3, done: true },
    ]);
  });

  it("are checked by mocks that bite: the texture cache, which needs three.js, does not load", async () => {
    const failure = await import("@/components/three/materials/texture-cache").then(
      () => null,
      (error: unknown) => error,
    );
    // Vitest reports a throwing mock factory as its own error, with the factory's as the cause.
    expect(String((failure as Error | null)?.cause)).toContain("three in worker");
  });
});
