"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  Box3,
  Color,
  Group,
  InstancedMesh,
  Mesh,
  MeshDepthMaterial,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type Scene,
  type WebGLRenderer,
} from "three";
import { HorizontalBlurShader } from "three/examples/jsm/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/examples/jsm/shaders/VerticalBlurShader.js";

import { overrideProxies } from "../canvas/shadow-depth-variants";
import { registerWarmup } from "../canvas/warmup-registry";
import { SHADOW_TAIL_CUTOFF, shadowBlurStep, shadowHeight, shadowReach, STUDIO_SHADOW_LAYERS, type ShadowLayer } from "./shadow-extent";
import { useStage } from "./stage-context";

/**
 * Soft contact shadows on an invisible ground (y = 0), rendered from below as a blurred depth
 * map. Two layers read like studio photography: a tight, dark core where the product touches the
 * table and a wide, faint penumbra (STUDIO_SHADOW_LAYERS). The planes are transparent, so on a
 * transparent canvas the shadow is baked into the alpha channel of the image.
 *
 * The shadow always fades out into nothing, never into an edge:
 * - the planes are fitted around the footprint of whatever casts shadow, with room for the whole
 *   penumbra, every time the shadows render (an exploding model takes its shadow along);
 * - the faintest stretch of the blur's tail fades to zero (SHADOW_TAIL_CUTOFF), so the shadow
 *   ends at a known distance from the footprint (shadow-extent.ts), which the framing keeps in frame;
 * - a band along the edges of each plane, and on request along the edges of the frame
 *   (`frameFade`), clears whatever might still reach them.
 *
 * Shadows re-render only when the stage reports movement (`requestShadowUpdate`), not on camera
 * moves, because they do not depend on the camera. A live stage re-renders them at most
 * MAX_PASSES_PER_SECOND times (a scrubbed explode moves the model every frame, and a pass is
 * several full-target draws per layer), always with a trailing pass, so the shadow comes to rest
 * where the model does. Stills (`deterministic`) render them on every frame, as before.
 *
 * The depth override and the blur passes are not part of the scene, so the renderer cannot compile
 * them with it: they are registered with the canvas's warm-up (warmup-registry.ts), which compiles
 * them before the first frame and draws one pass in its hidden warm frame.
 */

interface LayerResources {
  layer: ShadowLayer;
  target: WebGLRenderTarget;
  blurTarget: WebGLRenderTarget;
  camera: OrthographicCamera;
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
}

const SHADOW_COLOR = new Color("#0b0a09");
/** Width of the band along a plane's edges that fades to zero, as a share of the shadow's reach. */
const PLANE_EDGE_BAND = 0.25;
/** Share of a frame-fade band, nearest the edge, where the shadow is fully clear. */
const FRAME_CLEAR = 0.4;
/** The second blur pass runs at this share of the first one's step (smooths the first's taps). */
const SECOND_PASS = 0.4;

/** No fade toward the frame's edges. Shared: never mutate it. */
export const NO_FRAME_FADE = new Vector4(0, 0, 0, 0);

const PLANE_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec4 vClip;

void main() {
  vUv = uv;
  vClip = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  gl_Position = vClip;
}
`;

const PLANE_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D map;
uniform vec3 color;
uniform float strength;
uniform float cutoff;
uniform vec2 planeSize;
uniform float edgeBand;
uniform vec4 frameFade;
varying vec2 vUv;
varying vec4 vClip;

float edgeFade( float distanceToEdge, float band ) {
  return band > 0.0 ? smoothstep( band * ${FRAME_CLEAR.toFixed(2)}, band, distanceToEdge ) : 1.0;
}

void main() {
  float shade = texture2D( map, vUv ).a;
  // The faintest stretch of the blur's tail fades to nothing: the shadow ends at a known reach.
  shade *= smoothstep( cutoff, 2.0 * cutoff, shade );
  // Nothing reaches the edges of the plane (metres from them).
  vec2 inside = min( vUv, 1.0 - vUv ) * planeSize;
  shade *= smoothstep( 0.0, edgeBand, inside.x ) * smoothstep( 0.0, edgeBand, inside.y );
  // Nor, on request, the edges of the frame: top, right, bottom, left.
  vec2 ndc = vClip.xy / vClip.w;
  shade *= edgeFade( 1.0 - ndc.y, frameFade.x ) * edgeFade( 1.0 - ndc.x, frameFade.y );
  shade *= edgeFade( 1.0 + ndc.y, frameFade.z ) * edgeFade( 1.0 + ndc.x, frameFade.w );
  gl_FragColor = vec4( color, shade * strength );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Renders height as alpha: 1 on the ground, 0 at the layer's `far` (the camera looks up). */
function createDepthMaterial(): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("vec4( vec3( 1.0 - fragCoordZ ), opacity );", "vec4( vec3( 0.0 ), 1.0 - fragCoordZ );");
  };
  return material;
}

function createLayer(layer: ShadowLayer, resolution: number, geometry: PlaneGeometry): LayerResources {
  const target = new WebGLRenderTarget(resolution, resolution);
  const blurTarget = new WebGLRenderTarget(resolution, resolution);
  target.texture.generateMipmaps = false;
  blurTarget.texture.generateMipmaps = false;
  // Sized and placed on every render (placeLayers); looks straight up from the ground plane.
  const camera = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, layer.far);
  camera.rotation.x = Math.PI / 2;
  const material = new ShaderMaterial({
    uniforms: {
      map: { value: target.texture },
      color: { value: SHADOW_COLOR },
      strength: { value: layer.opacity },
      cutoff: { value: SHADOW_TAIL_CUTOFF },
      planeSize: { value: new Vector2(1, 1) },
      edgeBand: { value: 1 },
      frameFade: { value: NO_FRAME_FADE },
    },
    vertexShader: PLANE_VERTEX_SHADER,
    fragmentShader: PLANE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = -1;
  mesh.visible = false;
  mesh.userData.excludeFromFit = true;
  return { layer, target, blurTarget, camera, mesh };
}

/** Full-screen quad and camera for the separable blur passes (UVs map 1:1 to the target). */
interface BlurPass {
  quad: Mesh<PlaneGeometry>;
  camera: OrthographicCamera;
  horizontal: ShaderMaterial;
  vertical: ShaderMaterial;
}

function createBlurPass(): BlurPass {
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.position.z = -0.5;
  quad.updateMatrixWorld();
  const horizontal = new ShaderMaterial(HorizontalBlurShader);
  const vertical = new ShaderMaterial(VerticalBlurShader);
  horizontal.depthTest = false;
  vertical.depthTest = false;
  return { quad, camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1), horizontal, vertical };
}

/** One separable blur, `stepU` and `stepV` in texture coordinates per tap. */
function blur(gl: WebGLRenderer, layer: LayerResources, pass: BlurPass, stepU: number, stepV: number) {
  pass.quad.material = pass.horizontal;
  pass.horizontal.uniforms.tDiffuse.value = layer.target.texture;
  pass.horizontal.uniforms.h.value = stepU;
  gl.setRenderTarget(layer.blurTarget);
  gl.render(pass.quad, pass.camera);
  pass.quad.material = pass.vertical;
  pass.vertical.uniforms.tDiffuse.value = layer.blurTarget.texture;
  pass.vertical.uniforms.v.value = stepV;
  gl.setRenderTarget(layer.target);
  gl.render(pass.quad, pass.camera);
}

interface ShadowResources {
  layers: LayerResources[];
  group: Group;
  geometry: PlaneGeometry;
  blurPass: BlurPass;
  depthMaterial: MeshDepthMaterial;
  /** Highest point that still casts shadow. */
  ceiling: number;
}

function createResources(layers: readonly ShadowLayer[], resolution: number): ShadowResources {
  // A unit plane in XZ; the meshes scale it (z mirrored, so texture v runs along +Z like the camera's up).
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const created = layers.map((layer) => createLayer(layer, resolution, geometry));
  const group = new Group();
  created.forEach((layer) => group.add(layer.mesh, layer.camera));
  return { layers: created, group, geometry, blurPass: createBlurPass(), depthMaterial: createDepthMaterial(), ceiling: shadowHeight(layers) };
}

function disposeResources(resources: ShadowResources) {
  for (const layer of resources.layers) {
    layer.target.dispose();
    layer.blurTarget.dispose();
    layer.mesh.material.dispose();
  }
  resources.geometry.dispose();
  resources.blurPass.quad.geometry.dispose();
  resources.blurPass.horizontal.dispose();
  resources.blurPass.vertical.dispose();
  resources.depthMaterial.dispose();
}

const meshBox = new Box3();

/** World-space box around every visible mesh low enough to cast shadow (the shadow planes aside). */
function measureFootprint(scene: Scene, ceiling: number, out: Box3): Box3 {
  out.makeEmpty();
  scene.traverseVisible((object) => {
    if (!(object instanceof Mesh) || object.userData.excludeFromFit) return;
    if (object instanceof InstancedMesh) {
      if (object.boundingBox === null) object.computeBoundingBox();
      if (object.boundingBox) meshBox.copy(object.boundingBox);
    } else {
      if (object.geometry.boundingBox === null) object.geometry.computeBoundingBox();
      if (object.geometry.boundingBox) meshBox.copy(object.geometry.boundingBox);
    }
    meshBox.applyMatrix4(object.matrixWorld);
    if (!meshBox.isEmpty() && meshBox.min.y <= ceiling) out.union(meshBox);
  });
  return out;
}

/**
 * Fits the shadow cameras and planes around the footprint, with the shadow's reach and the fading
 * band beyond it on every side. Returns the plane's size (metres along x and z).
 */
function placeLayers(layers: LayerResources[], footprint: Box3, radius: number): { width: number; depth: number } {
  const reach = shadowReach(radius, layers.map((resource) => resource.layer));
  const band = reach * PLANE_EDGE_BAND;
  const width = footprint.max.x - footprint.min.x + (reach + band) * 2;
  const depth = footprint.max.z - footprint.min.z + (reach + band) * 2;
  const x = (footprint.min.x + footprint.max.x) / 2;
  const z = (footprint.min.z + footprint.max.z) / 2;
  for (const { camera, mesh } of layers) {
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = depth / 2;
    camera.bottom = -depth / 2;
    camera.position.set(x, 0, z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    mesh.position.set(x, 0, z);
    mesh.scale.set(width, 1, -depth);
    mesh.material.uniforms.planeSize.value.set(width, depth);
    mesh.material.uniforms.edgeBand.value = band;
  }
  return { width, depth };
}

/** Scales every layer's calibrated opacity (the appearance's stage tone). */
function applyStrength(layers: LayerResources[], strength: number): void {
  for (const resource of layers) resource.mesh.material.uniforms.strength.value = resource.layer.opacity * strength;
}

export interface ContactShadowsProps {
  /** Radius of everything on the stage, metres: sets how soft the shadow is and how far it reaches. */
  radius: number;
  /** Resolution of each layer's shadow map. */
  resolution?: number;
  layers?: readonly ShadowLayer[];
  /**
   * Fade toward the edges of the frame, for each edge (x top, y right, z bottom, w left): the width
   * of the band, in normalised device units from that edge (2 spans the frame), over which the
   * shadow fades out; it is fully clear in the outer 40% of the band. 0 leaves an edge alone.
   * Read every frame (the object may be changed in place).
   */
  frameFade?: Vector4;
  /** Multiplies every layer's opacity: the appearance's stage tone (1 = as calibrated). */
  strength?: number;
}

const DEFAULT_RESOLUTION = 1024;
/** Most shadow passes a live stage renders per second. */
const MAX_PASSES_PER_SECOND = 30;
const PASS_INTERVAL_MS = 1000 / MAX_PASSES_PER_SECOND;
/** A frame this much early still counts as due (refreshes jitter around their period). */
const DUE_SLACK_MS = 1.5;

export function ContactShadows({
  radius,
  resolution = DEFAULT_RESOLUTION,
  layers = STUDIO_SHADOW_LAYERS,
  frameFade = NO_FRAME_FADE,
  strength = 1,
}: ContactShadowsProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const { shadowEpoch, deterministic } = useStage();
  const renderedEpoch = useRef(-1);
  const lastPassAt = useRef(Number.NEGATIVE_INFINITY);
  const trailingPass = useRef<number | undefined>(undefined);
  // The warm-up draws outside a frame; it reads the latest stage size here.
  const radiusRef = useRef(radius);
  const resources = useMemo(() => createResources(layers, resolution), [layers, resolution]);

  useEffect(() => () => disposeResources(resources), [resources]);
  useEffect(() => () => window.clearTimeout(trailingPass.current), []);
  useLayoutEffect(() => {
    radiusRef.current = radius;
  }, [radius]);

  // A layout effect: registered before the canvas's boot reads the sources (a passive effect of a
  // later sibling), and when the maps are rebuilt, before the old ones are disposed.
  useLayoutEffect(() => {
    const unregisterDepth = registerWarmup(gl, {
      target: "offscreen",
      objects: () => overrideProxies(scene, resources.depthMaterial),
      warm: () => {
        renderedEpoch.current = shadowEpoch.current;
        lastPassAt.current = performance.now();
        renderShadows(gl, scene, resources, radiusRef.current);
      },
    });
    const { quad, horizontal, vertical } = resources.blurPass;
    const unregisterBlur = registerWarmup(gl, {
      target: "offscreen",
      standalone: true,
      objects: () => [new Mesh(quad.geometry, horizontal), new Mesh(quad.geometry, vertical)],
    });
    return () => {
      unregisterDepth();
      unregisterBlur();
    };
  }, [gl, scene, resources, shadowEpoch]);

  useEffect(() => {
    applyStrength(resources.layers, strength);
    invalidate();
  }, [resources, strength, invalidate]);

  // New maps, or a new stage size (softness and reach follow it): render the shadows again.
  useEffect(() => {
    renderedEpoch.current = -1;
    invalidate();
  }, [resources, radius, invalidate]);

  useFrame(() => {
    applyFrameFade(resources, frameFade);
    if (!deterministic) {
      if (renderedEpoch.current === shadowEpoch.current) return;
      const now = performance.now();
      const wait = lastPassAt.current + PASS_INTERVAL_MS - DUE_SLACK_MS - now;
      if (wait > 0) {
        // Too soon after the last pass: render once the interval is up, even if nothing else asks
        // for a frame by then, so the last movement is never left out.
        trailingPass.current ??= window.setTimeout(() => {
          trailingPass.current = undefined;
          invalidate();
        }, wait);
        return;
      }
      lastPassAt.current = now;
      window.clearTimeout(trailingPass.current);
      trailingPass.current = undefined;
    }
    renderedEpoch.current = shadowEpoch.current;
    renderShadows(gl, scene, resources, radius);
  });

  return <primitive object={resources.group} />;
}

function applyFrameFade(resources: ShadowResources, frameFade: Vector4) {
  for (const layer of resources.layers) layer.mesh.material.uniforms.frameFade.value = frameFade;
}

const scratchColor = new Color();
const scratchFootprint = new Box3();

function renderShadows(gl: WebGLRenderer, scene: Scene, resources: ShadowResources, radius: number) {
  scene.updateMatrixWorld();
  const footprint = measureFootprint(scene, resources.ceiling, scratchFootprint);
  if (footprint.isEmpty()) {
    resources.layers.forEach((layer) => (layer.mesh.visible = false));
    return;
  }
  const { width, depth } = placeLayers(resources.layers, footprint, radius);

  const background = scene.background;
  const override = scene.overrideMaterial;
  const previousTarget = gl.getRenderTarget();
  const clearColor = gl.getClearColor(scratchColor).clone();
  const clearAlpha = gl.getClearAlpha();
  // The depth passes need no key-light shadow map; the next frame of the scene renders it as usual.
  const shadowMapAutoUpdate = gl.shadowMap.autoUpdate;
  gl.shadowMap.autoUpdate = false;
  scene.background = null;
  resources.layers.forEach((layer) => (layer.mesh.visible = false));
  scene.overrideMaterial = resources.depthMaterial;
  gl.setClearColor(0x000000, 0);
  for (const layer of resources.layers) {
    gl.setRenderTarget(layer.target);
    gl.clear();
    gl.render(scene, layer.camera);
    const step = shadowBlurStep(layer.layer, radius);
    blur(gl, layer, resources.blurPass, step / width, step / depth);
    blur(gl, layer, resources.blurPass, (step * SECOND_PASS) / width, (step * SECOND_PASS) / depth);
  }
  scene.overrideMaterial = override;
  scene.background = background;
  resources.layers.forEach((layer) => (layer.mesh.visible = true));
  gl.shadowMap.autoUpdate = shadowMapAutoUpdate;
  gl.setClearColor(clearColor, clearAlpha);
  gl.setRenderTarget(previousTarget);
}
