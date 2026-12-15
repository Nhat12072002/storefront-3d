import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * A guard on the three.js version the 3D runtime mirrors. The boot (src/components/three/canvas)
 * copies how three r187 picks shadow-map depth materials (WebGLShadowMap.getDepthMaterial, in
 * shadow-depth-variants.ts) and borrows PMREMGenerator's private _renderCube and _compileMaterial
 * (precompile-scene.tsx). When three moves, re-read both and update them, then this pin.
 *
 * three's package.json is not exported, so it is read from node_modules.
 */
function installedVersion(name: string): string {
  const manifest = JSON.parse(readFileSync(path.join(process.cwd(), "node_modules", name, "package.json"), "utf8")) as { version: string };
  return manifest.version;
}

describe("three version", () => {
  it("is r187, the release the shadow and environment warm-ups mirror", () => {
    expect(installedVersion("three")).toMatch(/^0\.187\./);
  });

  it("has type definitions of the same release", () => {
    expect(installedVersion("@types/three")).toMatch(/^0\.187\./);
  });
});
