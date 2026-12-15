import {
  Group,
  InstancedMesh,
  Mesh,
  type BufferGeometry,
  type Camera,
  type Material,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three";

import { registerWarmup } from "../canvas/warmup-registry";

/**
 * Compiles the shader programs some of a scene's materials are about to switch to, before they
 * switch. three.js picks a material's program by what it uses (maps, clear coat, sheen,
 * anisotropy); a material that starts using one of those mid-animation links a new program inside
 * a visible frame, which stalls the page on some drivers. So stand-ins in the coming states are
 * compiled first: through the stage's warm-up registry (canvas/warmup-registry.ts), so a compile
 * gate that runs now includes them, and directly, to know when they have linked. Their textures
 * are uploaded on the way.
 */

/** A warm-up that has not linked by then lets the change go ahead; the frame links what is left. */
const READY_TIMEOUT_MS = 2_000;

export interface MaterialWarmUp {
  /** Settles once the stand-ins' programs have linked, or after READY_TIMEOUT_MS. Never rejects. */
  ready: Promise<void>;
  /**
   * Unregisters and disposes the stand-ins. Call it once the real materials have reached the last
   * state (their programs then belong to them): disposing a stand-in before releases a program
   * the material has yet to use.
   */
  release: () => void;
}

function materialsOf(object: Object3D): Material[] {
  const material = (object as Partial<Mesh>).material;
  if (!material) return [];
  return Array.isArray(material) ? material : [material];
}

/** The textures a material samples that are ready to upload. */
function texturesOf(material: Material): Texture[] {
  return Object.values(material).filter((value): value is Texture => {
    const texture = value as Texture | null;
    return texture?.isTexture === true && texture.version > 0 && Boolean(texture.image);
  });
}

function transmits(material: Material): boolean {
  return ((material as Material & { transmission?: number }).transmission ?? 0) > 0;
}

/** What, besides the material, selects a mesh's program: the kind of object and its geometry's attributes. */
function meshKey(mesh: Mesh): string {
  const geometry = mesh.geometry as BufferGeometry;
  const instanced = mesh instanceof InstancedMesh;
  return [
    instanced ? "instanced" : "single",
    instanced && mesh.instanceColor !== null ? "instance-color" : "",
    Object.keys(geometry.attributes).sort().join("+"),
    Object.keys(geometry.morphAttributes).sort().join("+"),
  ].join(",");
}

function standInFor(source: Mesh, material: Material): Mesh {
  if (!(source instanceof InstancedMesh)) return new Mesh(source.geometry, material);
  const instanced = new InstancedMesh(source.geometry, material, 1);
  // Only whether instance colours exist selects the program; the stand-in shares the source's.
  instanced.instanceColor = source.instanceColor;
  return instanced;
}

/**
 * Warms up `states`: for each material of the scene, the stand-in materials it will pass through.
 * Every mesh drawn with one of those materials lends its geometry and kind to a stand-in mesh per
 * state (one per distinct kind). The stand-ins stay out of the scene; the caller owns the stand-in
 * materials until `release`, which disposes them.
 */
export function warmUpMaterialStates(
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  states: ReadonlyMap<Material, readonly Material[]>,
): MaterialWarmUp {
  const group = new Group();
  const added = new Set<string>();
  let hasTransmission = false;
  scene.traverse((object) => {
    for (const material of materialsOf(object)) {
      if (transmits(material)) hasTransmission = true;
      const replacements = states.get(material);
      if (!replacements || !(object instanceof Mesh)) continue;
      for (const replacement of replacements) {
        const key = `${replacement.uuid}|${meshKey(object)}`;
        if (added.has(key)) continue;
        added.add(key);
        group.add(standInFor(object, replacement));
      }
    }
  });

  const objects = () => [group];
  const unregister = [registerWarmup(gl, { target: "screen", objects })];
  // Something transmits: every frame also draws the opaque materials into the transmission
  // pre-pass target, with that target's program variants.
  if (hasTransmission) unregister.push(registerWarmup(gl, { target: "offscreen", objects }));

  // The coming maps go to the GPU now as well, rather than inside the first frame that samples them.
  states.forEach((replacements) => replacements.forEach((material) => texturesOf(material).forEach((texture) => gl.initTexture(texture))));

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, READY_TIMEOUT_MS);
  });
  // A renderer that cannot compile now (a lost context) only lets the change go ahead unwarmed.
  const linked = (async () => {
    await gl.compileAsync(group, camera, scene);
  })().catch(() => undefined);
  const ready = Promise.race([linked, timeout]).finally(() => clearTimeout(timer));

  let isReleased = false;
  return {
    ready,
    release: () => {
      if (isReleased) return;
      isReleased = true;
      unregister.forEach((remove) => remove());
      group.children.forEach((child) => {
        if (child instanceof InstancedMesh) child.dispose();
      });
      group.clear();
      states.forEach((replacements) => replacements.forEach((material) => material.dispose()));
    },
  };
}
