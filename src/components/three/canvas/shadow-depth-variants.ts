import {
  BackSide,
  DoubleSide,
  FrontSide,
  InstancedMesh,
  Mesh,
  MeshDepthMaterial,
  VSMShadowMap,
  type BufferGeometry,
  type Material,
  type Object3D,
  type ShadowMapType,
  type Side,
  type Texture,
} from "three";

/**
 * Stand-ins for the shader programs drawn into shadow maps, so a boot can compile them before the
 * first frame (WebGLRenderer.compile() never sees them: they are not the scene's materials).
 *
 * - shadowDepthProxies mirrors three r187's WebGLShadowMap.getDepthMaterial: the key light draws
 *   every caster with one MeshDepthMaterial (BasicDepthPacking), its side flipped for PCF
 *   (Front to Back, Back to Front, Double stays), carrying the caster's `map`, `alphaMap`,
 *   `alphaTest` (0.5 for alphaToCoverage), displacement, wireframe and clipping; a caster that
 *   needs its own copy gets a clone, which links the same program. A guard test pins the three
 *   version: re-check getDepthMaterial when it moves (tests/unit/three-version.test.ts).
 * - overrideProxies does the same for a scene override material (ContactShadows' depth pass),
 *   which draws every mesh as is, apart from materials that refuse overrides.
 * - transmissionProxies covers the renderer's transmission pre-pass, which draws the opaque
 *   materials once more into a render target whenever something on the stage transmits light.
 *
 * A program is keyed by more than the material: instancing (and instance colours), the geometry's
 * normal and morph attributes, the texture channels in use. Each distinct combination gets one
 * stand-in, built on the geometry of the first object that needs it. Stand-ins only exist to be
 * compiled: they are never added to a scene. Their materials link the programs; dispose them only
 * when the renderer goes, or the shadow pass may meet a variant whose program was released.
 */

const SHADOW_SIDE: Record<Side, Side> = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };

/** Texture slot in a program key: whether it is set and the uv channel it reads. */
function channel(texture: Texture | null | undefined): string {
  return texture ? String(texture.channel) : "-";
}

function materialsOf(mesh: Mesh): Material[] {
  const material = mesh.material as Material | Material[] | null | undefined;
  if (!material) return [];
  return Array.isArray(material) ? material.filter(Boolean) : [material];
}

/** The parts of a program key the drawn object and its geometry decide. */
function objectKey(mesh: Mesh): string {
  const geometry = mesh.geometry as BufferGeometry;
  const morph = geometry.morphAttributes;
  const morphCount = (morph.position ?? morph.normal ?? morph.color)?.length ?? 0;
  const instanced = mesh instanceof InstancedMesh;
  return [
    instanced ? "instanced" : "single",
    instanced && mesh.instanceColor !== null ? "instance-color" : "",
    instanced && mesh.morphTexture !== null ? "instance-morph" : "",
    geometry.attributes.position ? "position" : "",
    geometry.attributes.normal ? "normal" : "",
    morph.position ? "morph-position" : "",
    morph.normal ? "morph-normal" : "",
    morph.color ? "morph-color" : "",
    morphCount,
  ].join(",");
}

/** A mesh like `source` (same kind of object) drawing `geometry` with `material`, never rendered. */
function standIn(source: Mesh, geometry: BufferGeometry, material: Material, variant: string): Mesh {
  let proxy: Mesh;
  if (source instanceof InstancedMesh) {
    const instanced = new InstancedMesh(geometry, material, 1);
    // Only whether these exist selects the program; the stand-in shares the caster's.
    instanced.instanceColor = source.instanceColor;
    instanced.morphTexture = source.morphTexture;
    proxy = instanced;
  } else proxy = new Mesh(geometry, material);
  proxy.name = `warm-up ${variant}`;
  proxy.userData.variant = variant;
  return proxy;
}

function castsShadow(object: Object3D, type: ShadowMapType): boolean {
  return object.castShadow || (object.receiveShadow && type === VSMShadowMap);
}

/** The depth material WebGLShadowMap would draw `material` with, as a fresh copy. */
function depthMaterialFor(mesh: Mesh, material: Material, type: ShadowMapType): Material {
  // A custom depth material is drawn itself (with the same properties written onto it).
  const custom = mesh.customDepthMaterial as Material | undefined;
  const depth = custom ?? new MeshDepthMaterial();
  // Made here, so the caller disposes it with the stand-in (a custom material belongs to its mesh).
  if (!custom) depth.userData.isWarmUpStandIn = true;
  depth.visible = true;
  if (type === VSMShadowMap) depth.side = material.shadowSide ?? material.side;
  else depth.side = material.shadowSide ?? SHADOW_SIDE[material.side];
  const source = material as Material & DepthSourceProperties;
  const target = depth as Material & DepthSourceProperties;
  target.wireframe = source.wireframe === true;
  target.alphaMap = source.alphaMap ?? null;
  target.alphaTest = source.alphaToCoverage === true ? 0.5 : source.alphaTest;
  target.map = source.map ?? null;
  target.clipShadows = source.clipShadows;
  target.clippingPlanes = source.clippingPlanes;
  target.clipIntersection = source.clipIntersection;
  target.displacementMap = source.displacementMap ?? null;
  target.displacementScale = source.displacementScale ?? 1;
  target.displacementBias = source.displacementBias ?? 0;
  return depth;
}

/** Properties getDepthMaterial copies; on a generic Material some are absent. */
interface DepthSourceProperties {
  wireframe?: boolean;
  map?: Texture | null;
  alphaMap?: Texture | null;
  displacementMap?: Texture | null;
  displacementScale?: number;
  displacementBias?: number;
}

/** The parts of a depth program key the caster's material decides. */
function depthMaterialKey(mesh: Mesh, material: Material, type: ShadowMapType): string {
  const source = material as Material & DepthSourceProperties;
  const side = material.shadowSide ?? (type === VSMShadowMap ? material.side : SHADOW_SIDE[material.side]);
  const alphaTest = material.alphaToCoverage === true || material.alphaTest > 0;
  const clipping = material.clipShadows && Array.isArray(material.clippingPlanes) ? `${material.clippingPlanes.length}${material.clipIntersection ? "∩" : ""}` : "0";
  const wireframe = source.wireframe === true;
  const custom = (mesh.customDepthMaterial as Material | undefined)?.uuid ?? "default";
  return [
    custom,
    `side ${side}`,
    `map ${channel(source.map)}`,
    `alphaMap ${channel(source.alphaMap)}`,
    alphaTest ? "alphaTest" : "",
    `displacement ${channel(source.displacementMap)}`,
    wireframe ? "wireframe" : "",
    `clip ${clipping}`,
  ].join(",");
}

/**
 * One stand-in per depth program the key light's shadow pass can draw in `scene`: for every
 * shadow caster, visible or not (a hidden part may show later, as a driver does when a model
 * opens), and every material it has.
 */
export function shadowDepthProxies(scene: Object3D, type: ShadowMapType): Object3D[] {
  const proxies = new Map<string, Object3D>();
  scene.traverse((object) => {
    if (!(object instanceof Mesh) || !castsShadow(object, type)) return;
    for (const material of materialsOf(object)) {
      const variant = `depth|${depthMaterialKey(object, material, type)}|${objectKey(object)}`;
      if (proxies.has(variant)) continue;
      proxies.set(variant, standIn(object, object.geometry, depthMaterialFor(object, material, type), variant));
    }
  });
  return [...proxies.values()];
}

/**
 * One stand-in per program `material` draws when it overrides `scene` (`scene.overrideMaterial`),
 * for every mesh, visible or not. A material that refuses overrides (`allowOverride` false) is
 * drawn itself, so it gets a stand-in of its own.
 */
export function overrideProxies(scene: Object3D, material: Material): Object3D[] {
  const proxies = new Map<string, Object3D>();
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    for (const own of materialsOf(object)) {
      const drawn = own.allowOverride === false ? own : material;
      const variant = `override|${drawn === material ? "override" : drawn.uuid}|${objectKey(object)}`;
      if (proxies.has(variant)) continue;
      proxies.set(variant, standIn(object, object.geometry, drawn, variant));
    }
  });
  return [...proxies.values()];
}

function transmits(material: Material): boolean {
  return ((material as Material & { transmission?: number }).transmission ?? 0) > 0;
}

export interface TransmissionProxies {
  /** Opaque materials as the pre-pass draws them: compile with a render target bound. */
  opaque: Object3D[];
  /**
   * Double-sided transmissive materials, whose back faces the pre-pass draws first (where the
   * browser lacks WEBGL_multisampled_render_to_texture): compile with a target bound and the
   * material's side set to BackSide for the call.
   */
  backFaces: Object3D[];
}

/**
 * Stand-ins for three r187's transmission pre-pass (WebGLRenderer.renderTransmissionPass). When a
 * material with `transmission` above 0 is drawn, every frame first draws the opaque materials (not
 * transparent, not transmissive) into a render target, so they need the target's program
 * variants (linear output, no tone mapping) on top of the canvas ones. Empty when nothing in
 * `scene` transmits; otherwise one stand-in per material and kind of object, visible or not.
 */
export function transmissionProxies(scene: Object3D): TransmissionProxies {
  const meshes: Mesh[] = [];
  scene.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  if (!meshes.some((mesh) => materialsOf(mesh).some(transmits))) return { opaque: [], backFaces: [] };

  const opaque = new Map<string, Object3D>();
  const backFaces = new Map<string, Object3D>();
  for (const mesh of meshes) {
    for (const material of materialsOf(mesh)) {
      const isTransmissive = transmits(material);
      if (isTransmissive ? material.side !== DoubleSide : material.transparent) continue;
      const into = isTransmissive ? backFaces : opaque;
      const variant = `${isTransmissive ? "transmission-back" : "transmission"}|${material.uuid}|${objectKey(mesh)}`;
      if (!into.has(variant)) into.set(variant, standIn(mesh, mesh.geometry, material, variant));
    }
  }
  return { opaque: [...opaque.values()], backFaces: [...backFaces.values()] };
}
