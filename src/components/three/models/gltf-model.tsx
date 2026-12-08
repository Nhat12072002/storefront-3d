"use client";

import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Box3, Mesh, Vector3, type Group } from "three";
import { KTX2Loader } from "three-stdlib";

import type { GltfDescriptor } from "@/lib/three/model-descriptor";

import { useStage } from "../stage/stage-context";
import { PART_NAMES } from "./types";

/**
 * Drop-in GLB/GLTF model from /public/models. Decoders are served locally from /public/three
 * (copied by `npm run assets:decoders`), never from a CDN. The model is centred on the stage,
 * stood on the ground and scaled so its largest side measures DEFAULT_EXTENT × `scale` metres.
 */
export const DRACO_DECODER_PATH = "/three/draco/";
export const BASIS_TRANSCODER_PATH = "/three/basis/";
/** Largest side of a GLB model at scale 1, metres (the size of a pair of headphones). */
const DEFAULT_EXTENT = 0.22;
const DEG = Math.PI / 180;

let ktx2Loader: KTX2Loader | null = null;

function useKtx2Extension() {
  const gl = useThree((state) => state.gl);
  return (loader: Parameters<NonNullable<Parameters<typeof useGLTF>[3]>>[0]) => {
    if (!ktx2Loader) ktx2Loader = new KTX2Loader().setTranscoderPath(BASIS_TRANSCODER_PATH).detectSupport(gl);
    loader.setKTX2Loader(ktx2Loader);
  };
}

function normalise(scene: Group, descriptor: GltfDescriptor): Group {
  const model = scene.clone(true);
  model.traverse((object) => {
    if (object instanceof Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  model.rotation.y = descriptor.rotationY * DEG;
  model.updateMatrixWorld(true);
  const box = new Box3().setFromObject(model);
  const size = box.getSize(new Vector3());
  const scale = (DEFAULT_EXTENT / Math.max(size.x, size.y, size.z, 1e-6)) * descriptor.scale;
  const center = box.getCenter(new Vector3());
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  return model;
}

export function GltfModel({ descriptor }: { descriptor: GltfDescriptor }) {
  const extendLoader = useKtx2Extension();
  const { scene } = useGLTF(descriptor.src, DRACO_DECODER_PATH, true, extendLoader);
  const model = useMemo(() => normalise(scene, descriptor), [scene, descriptor]);
  const { requestShadowUpdate } = useStage();
  useEffect(() => requestShadowUpdate(), [model, requestShadowUpdate]);
  return (
    <group name={PART_NAMES.root}>
      <primitive object={model} />
    </group>
  );
}
