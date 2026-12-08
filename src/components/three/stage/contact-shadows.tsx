"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  WebGLRenderTarget,
  type Scene,
  type WebGLRenderer,
} from "three";
import { HorizontalBlurShader } from "three/examples/jsm/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/examples/jsm/shaders/VerticalBlurShader.js";

import { useStage } from "./stage-context";

/**
 * Soft contact shadows on an invisible ground (y = 0), rendered from below as a blurred depth
 * map. Two layers read like studio photography: a tight, dark core where the product touches the
 * table and a wide, faint penumbra. The planes are transparent, so on a transparent canvas the
 * shadow is baked into the alpha channel of the image.
 *
 * Shadows re-render only when the stage reports movement (`requestShadowUpdate`), not on camera
 * moves, because they do not depend on the camera.
 */

export interface ShadowLayer {
  /** Height above the ground that still casts shadow, metres. */
  far: number;
  /** Blur in texels of a 256 px map. */
  blur: number;
  opacity: number;
}

export const STUDIO_SHADOW_LAYERS: readonly ShadowLayer[] = [
  { far: 0.035, blur: 1.4, opacity: 0.75 },
  { far: 0.22, blur: 5.5, opacity: 0.42 },
];

interface LayerResources {
  target: WebGLRenderTarget;
  blurTarget: WebGLRenderTarget;
  camera: OrthographicCamera;
  mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  layer: ShadowLayer;
}

const SHADOW_COLOR = new Color("#0b0a09");

function createDepthMaterial(): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.shadowColor = { value: SHADOW_COLOR };
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform vec3 shadowColor;\nvoid main() {")
      .replace("vec4( vec3( 1.0 - fragCoordZ ), opacity );", "vec4( shadowColor, ( 1.0 - fragCoordZ ) );");
  };
  return material;
}

function createLayer(layer: ShadowLayer, width: number, depth: number, resolution: number): LayerResources {
  const target = new WebGLRenderTarget(resolution, resolution);
  const blurTarget = new WebGLRenderTarget(resolution, resolution);
  target.texture.generateMipmaps = false;
  blurTarget.texture.generateMipmaps = false;
  const camera = new OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0, layer.far);
  // Looks straight up from the ground plane.
  camera.rotation.x = Math.PI / 2;
  const geometry = new PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
  const material = new MeshBasicMaterial({ map: target.texture, transparent: true, opacity: layer.opacity, depthWrite: false });
  const mesh = new Mesh(geometry, material);
  mesh.scale.set(1, 1, -1);
  mesh.renderOrder = -1;
  mesh.userData.excludeFromFit = true;
  return { target, blurTarget, camera, mesh, layer };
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

function blur(gl: WebGLRenderer, layer: LayerResources, pass: BlurPass, amount: number) {
  pass.quad.material = pass.horizontal;
  pass.horizontal.uniforms.tDiffuse.value = layer.target.texture;
  pass.horizontal.uniforms.h.value = amount / 256;
  gl.setRenderTarget(layer.blurTarget);
  gl.render(pass.quad, pass.camera);
  pass.quad.material = pass.vertical;
  pass.vertical.uniforms.tDiffuse.value = layer.blurTarget.texture;
  pass.vertical.uniforms.v.value = amount / 256;
  gl.setRenderTarget(layer.target);
  gl.render(pass.quad, pass.camera);
}

export interface ContactShadowsProps {
  /** Ground area covered by the shadow map, metres (x by z). */
  width: number;
  depth: number;
  resolution?: number;
  layers?: readonly ShadowLayer[];
}

const DEFAULT_RESOLUTION = 1024;

export function ContactShadows({ width, depth, resolution = DEFAULT_RESOLUTION, layers = STUDIO_SHADOW_LAYERS }: ContactShadowsProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const { shadowEpoch, deterministic } = useStage();
  const renderedEpoch = useRef(-1);

  const resources = useMemo(() => {
    const created = layers.map((layer) => createLayer(layer, width, depth, resolution));
    const group = new Group();
    created.forEach((layer) => group.add(layer.mesh, layer.camera));
    return { layers: created, group, blurPass: createBlurPass(), depthMaterial: createDepthMaterial() };
  }, [layers, width, depth, resolution]);

  useEffect(() => {
    renderedEpoch.current = -1;
    return () => {
      for (const layer of resources.layers) {
        layer.target.dispose();
        layer.blurTarget.dispose();
        layer.mesh.geometry.dispose();
        layer.mesh.material.dispose();
      }
      resources.blurPass.quad.geometry.dispose();
      resources.blurPass.horizontal.dispose();
      resources.blurPass.vertical.dispose();
      resources.depthMaterial.dispose();
    };
  }, [resources]);

  useFrame(() => {
    if (!deterministic && renderedEpoch.current === shadowEpoch.current) return;
    renderedEpoch.current = shadowEpoch.current;
    renderShadows(gl, scene, resources);
  });

  return <primitive object={resources.group} />;
}

const scratchColor = new Color();

function renderShadows(
  gl: WebGLRenderer,
  scene: Scene,
  resources: { layers: LayerResources[]; blurPass: BlurPass; depthMaterial: MeshDepthMaterial },
) {
  const background = scene.background;
  const override = scene.overrideMaterial;
  const previousTarget = gl.getRenderTarget();
  const clearColor = gl.getClearColor(scratchColor).clone();
  const clearAlpha = gl.getClearAlpha();
  scene.background = null;
  resources.layers.forEach((layer) => (layer.mesh.visible = false));
  scene.overrideMaterial = resources.depthMaterial;
  gl.setClearColor(0x000000, 0);
  for (const layer of resources.layers) {
    gl.setRenderTarget(layer.target);
    gl.clear();
    gl.render(scene, layer.camera);
    blur(gl, layer, resources.blurPass, layer.layer.blur);
    blur(gl, layer, resources.blurPass, layer.layer.blur * 0.4);
  }
  scene.overrideMaterial = override;
  scene.background = background;
  resources.layers.forEach((layer) => (layer.mesh.visible = true));
  gl.setClearColor(clearColor, clearAlpha);
  gl.setRenderTarget(previousTarget);
}
