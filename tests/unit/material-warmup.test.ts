import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BoxGeometry,
  InstancedMesh,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  type Material,
  type WebGLRenderer,
} from "three";

import { warmupSources } from "@/components/three/canvas/warmup-registry";
import { createFinishMaterial } from "@/components/three/materials/finishes";
import { warmUpMaterialStates } from "@/components/three/materials/material-warmup";
import { fadeStandIns } from "@/components/three/materials/use-colorway-materials";
import { getLabelMaterials } from "@/components/three/models/turntable/turntable-materials";

/**
 * A colourway fade must not link a shader program in a visible frame: the programs it will need
 * are compiled from stand-ins before it starts, and the record label keeps its materials (and so
 * its programs) when the platter mounts again.
 */

beforeEach(() => {
  // Textures these tests build outside a prepared model warn in development; not what is tested.
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function disposals(material: Material): () => number {
  let count = 0;
  material.addEventListener("dispose", () => {
    count += 1;
  });
  return () => count;
}

describe("fadeStandIns", () => {
  it("needs none when the fade keeps the program, as a colour change within a finish does", () => {
    const material = createFinishMaterial("gloss", "#202020", "body");
    expect(fadeStandIns(material, { hex: "#c03030", finish: "gloss" })).toEqual([]);
    expect(fadeStandIns(material, { hex: "#c03030", finish: "satin" })).toEqual([]);
  });

  it("warms the state a lobe fading in turns on, once when the end looks the same", () => {
    const material = createFinishMaterial("matte", "#202020", "body");
    const [standIn, ...rest] = fadeStandIns(material, { hex: "#202020", finish: "satin" });

    expect(rest).toEqual([]);
    expect(standIn.clearcoat).toBeGreaterThan(0);
    expect(standIn.userData.isWarmUpStandIn).toBe(true);
    expect(material.clearcoat).toBe(0);
  });

  it("warms the mid-fade state and the end when maps swap and a lobe fades out", () => {
    const material = createFinishMaterial("brushed-metal", "#c8c8c8", "accent");
    const [middle, end] = fadeStandIns(material, { hex: "#c8c8c8", finish: "gloss" });

    // The gloss maps (none) from the first frame, anisotropy still on until the last.
    expect([middle.normalMap, middle.roughnessMap]).toEqual([null, null]);
    expect(middle.anisotropy).toBeGreaterThan(0);
    expect(end.anisotropy).toBe(0);
    expect(end.clearcoat).toBe(1);
    // The real material keeps its maps until its fade starts.
    expect(material.normalMap).not.toBeNull();
  });
});

function fakeRenderer(compileAsync: () => Promise<unknown>) {
  return { compileAsync: vi.fn(compileAsync), initTexture: vi.fn() } as unknown as WebGLRenderer & {
    compileAsync: ReturnType<typeof vi.fn>;
    initTexture: ReturnType<typeof vi.fn>;
  };
}

describe("warmUpMaterialStates", () => {
  const camera = new PerspectiveCamera();

  function stage(extra: Material[] = []) {
    const body = new MeshPhysicalMaterial({ name: "body" });
    const other = new MeshPhysicalMaterial({ name: "other" });
    const scene = new Scene();
    const geometry = new BoxGeometry();
    scene.add(new Mesh(geometry, body), new Mesh(geometry.clone(), body), new Mesh(geometry, other), new InstancedMesh(geometry, body, 4));
    extra.forEach((material) => scene.add(new Mesh(geometry, material)));
    return { scene, body };
  }

  it("compiles a stand-in per state and kind of mesh, through the stage's registry", async () => {
    const { scene, body } = stage();
    const states = [createFinishMaterial("satin", "#808080", "a"), createFinishMaterial("brushed-metal", "#808080", "b")];
    const gl = fakeRenderer(async () => undefined);

    const warmUp = warmUpMaterialStates(gl, scene, camera, new Map([[body, states]]));
    await warmUp.ready;

    const sources = warmupSources(gl);
    expect(sources.map((source) => source.target)).toEqual(["screen"]);
    const [group] = sources[0].objects();
    // Two kinds of mesh wear `body` (single and instanced) times two states; `other` none.
    expect(group.children).toHaveLength(4);
    expect(new Set(group.children.map((child) => (child as Mesh).material))).toEqual(new Set(states));
    expect(group.children.filter((child) => child instanceof InstancedMesh)).toHaveLength(2);
    expect(gl.compileAsync).toHaveBeenCalledWith(group, camera, scene);
    // The brushed maps go to the GPU before the fade samples them.
    expect(gl.initTexture).toHaveBeenCalledWith(states[1].normalMap);
  });

  it("also compiles the transmission pre-pass variants when something transmits", () => {
    const { scene, body } = stage([new MeshPhysicalMaterial({ transmission: 1 })]);
    const gl = fakeRenderer(async () => undefined);

    warmUpMaterialStates(gl, scene, camera, new Map([[body, [new MeshPhysicalMaterial()]]]));

    expect(warmupSources(gl).map((source) => source.target)).toEqual(["screen", "offscreen"]);
  });

  it("unregisters and disposes its stand-ins on release, once", () => {
    const { scene, body } = stage();
    const standIn = new MeshPhysicalMaterial();
    const disposed = disposals(standIn);
    const gl = fakeRenderer(async () => undefined);

    const warmUp = warmUpMaterialStates(gl, scene, camera, new Map([[body, [standIn]]]));
    warmUp.release();
    warmUp.release();

    expect(warmupSources(gl)).toEqual([]);
    expect(disposed()).toBe(1);
  });

  it("lets the change go ahead after 2 seconds when the programs never report ready", async () => {
    vi.useFakeTimers();
    const { scene, body } = stage();
    const gl = fakeRenderer(() => new Promise(() => {}));
    let isReady = false;

    void warmUpMaterialStates(gl, scene, camera, new Map([[body, [new MeshPhysicalMaterial()]]])).ready.then(() => {
      isReady = true;
    });
    await vi.advanceTimersByTimeAsync(1_999);
    expect(isReady).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(isReady).toBe(true);
  });

  it("lets the change go ahead when the renderer cannot compile", async () => {
    const { scene, body } = stage();
    const gl = fakeRenderer(() => {
      throw new Error("context lost");
    });

    await expect(warmUpMaterialStates(gl, scene, camera, new Map([[body, [new MeshPhysicalMaterial()]]])).ready).resolves.toBeUndefined();
  });
});

describe("the record label's materials", () => {
  it("stay the same for a deck however often its platter mounts, and go with its detail material", () => {
    const detail = new MeshPhysicalMaterial({ name: "detail" });
    const labels = getLabelMaterials(detail);
    const paperDisposed = disposals(labels.paper);
    const printDisposed = disposals(labels.print);

    expect(getLabelMaterials(detail)).toBe(labels);
    expect(labels.paper).toBeInstanceOf(MeshStandardMaterial);
    expect(getLabelMaterials(new MeshPhysicalMaterial()).paper).not.toBe(labels.paper);
    expect([paperDisposed(), printDisposed()]).toEqual([0, 0]);

    detail.dispose();
    expect([paperDisposed(), printDisposed()]).toEqual([1, 1]);
  });
});
