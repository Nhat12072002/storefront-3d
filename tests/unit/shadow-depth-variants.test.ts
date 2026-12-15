import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  FrontSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  Texture,
  VSMShadowMap,
  type Material,
  type Object3D,
} from "three";
import { describe, expect, it } from "vitest";

import { overrideProxies, shadowDepthProxies, transmissionProxies } from "@/components/three/canvas/shadow-depth-variants";

/**
 * The stand-ins compiled for the key light's shadow pass and the contact shadows' override pass.
 * They must ask for the programs three r187's WebGLShadowMap.getDepthMaterial would draw with (see
 * three-version.test.ts), one per program, no more.
 */

function caster(material: Material | Material[], geometry: BufferGeometry = new BoxGeometry()): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  return mesh;
}

function stageOf(...objects: Object3D[]): Group {
  const group = new Group();
  group.add(...objects);
  return group;
}

function depthOf(proxy: Object3D): MeshDepthMaterial {
  return (proxy as Mesh).material as MeshDepthMaterial;
}

describe("shadow depth stand-ins", () => {
  it("flips the side the way the shadow pass does", () => {
    const sides = [FrontSide, BackSide, DoubleSide].map((side) => {
      const [proxy] = shadowDepthProxies(stageOf(caster(new MeshStandardMaterial({ side }))), PCFShadowMap);
      return depthOf(proxy).side;
    });
    expect(sides).toEqual([BackSide, FrontSide, DoubleSide]);
  });

  it("keeps the side for VSM and honours an explicit shadow side", () => {
    const [vsm] = shadowDepthProxies(stageOf(caster(new MeshStandardMaterial({ side: FrontSide }))), VSMShadowMap);
    expect(depthOf(vsm).side).toBe(FrontSide);

    const material = new MeshStandardMaterial({ side: FrontSide });
    material.shadowSide = FrontSide;
    const [explicit] = shadowDepthProxies(stageOf(caster(material)), PCFShadowMap);
    expect(depthOf(explicit).side).toBe(FrontSide);
  });

  it("makes one stand-in per program, not per caster", () => {
    const scene = stageOf(
      caster(new MeshStandardMaterial({ color: "red" })),
      caster(new MeshStandardMaterial({ color: "blue", roughness: 0.2 })),
      caster(new MeshBasicMaterial()),
      caster(new MeshStandardMaterial({ side: DoubleSide })),
    );
    const proxies = shadowDepthProxies(scene, PCFShadowMap);
    expect(proxies.map((proxy) => depthOf(proxy).side).sort()).toEqual([BackSide, DoubleSide].sort());
  });

  it("skips meshes that cast no shadow but keeps hidden casters", () => {
    const receiver = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ side: DoubleSide }));
    receiver.receiveShadow = true;
    const hidden = caster(new MeshStandardMaterial({ side: BackSide }));
    hidden.visible = false;

    const proxies = shadowDepthProxies(stageOf(receiver, hidden), PCFShadowMap);
    expect(proxies.map((proxy) => depthOf(proxy).side)).toEqual([FrontSide]);
    // Under VSM a receiver is drawn into the shadow map too.
    expect(shadowDepthProxies(stageOf(receiver), VSMShadowMap)).toHaveLength(1);
  });

  it("copies the textures and alpha test that select the program", () => {
    const map = new Texture();
    const alphaMap = new Texture();
    alphaMap.channel = 1;
    const cutout = new MeshStandardMaterial({ map, alphaMap, alphaTest: 0.3 });
    const coverage = new MeshStandardMaterial({ alphaToCoverage: true });

    const [first, second] = shadowDepthProxies(stageOf(caster(cutout), caster(coverage)), PCFShadowMap);
    expect(depthOf(first).map).toBe(map);
    expect(depthOf(first).alphaMap).toBe(alphaMap);
    expect(depthOf(first).alphaTest).toBe(0.3);
    expect(depthOf(second).map).toBeNull();
    expect(depthOf(second).alphaTest).toBe(0.5);
  });

  it("tells apart textures read from another uv channel", () => {
    const near = new Texture();
    const far = new Texture();
    far.channel = 2;
    const proxies = shadowDepthProxies(stageOf(caster(new MeshStandardMaterial({ map: near })), caster(new MeshStandardMaterial({ map: far }))), PCFShadowMap);
    expect(proxies).toHaveLength(2);
  });

  it("tells apart geometries with and without normals or morph targets", () => {
    const bare = new BufferGeometry();
    bare.setAttribute("position", new BufferAttribute(new Float32Array(9), 3));
    const morphing = new BoxGeometry();
    morphing.morphAttributes.position = [morphing.attributes.position.clone()];
    const material = new MeshStandardMaterial();

    const proxies = shadowDepthProxies(stageOf(caster(material), caster(material, bare), caster(material, morphing), caster(material)), PCFShadowMap);
    expect(proxies).toHaveLength(3);
  });

  it("draws an instanced caster with an instanced stand-in sharing its instance colours", () => {
    const material = new MeshStandardMaterial();
    const plain = new InstancedMesh(new BoxGeometry(), material, 4);
    plain.castShadow = true;
    const tinted = new InstancedMesh(new BoxGeometry(), material, 4);
    tinted.castShadow = true;
    tinted.setColorAt(0, new Color("white"));

    const proxies = shadowDepthProxies(stageOf(caster(material), plain, tinted), PCFShadowMap);
    expect(proxies).toHaveLength(3);
    const instanced = proxies.filter((proxy): proxy is InstancedMesh => proxy instanceof InstancedMesh);
    expect(instanced).toHaveLength(2);
    expect(instanced.some((proxy) => proxy.instanceColor === tinted.instanceColor)).toBe(true);
    expect(instanced.some((proxy) => proxy.instanceColor === null)).toBe(true);
  });

  it("gives every material of a multi-material caster its own stand-in", () => {
    const mesh = caster([new MeshStandardMaterial({ side: FrontSide }), new MeshStandardMaterial({ side: DoubleSide })]);
    expect(shadowDepthProxies(stageOf(mesh), PCFShadowMap)).toHaveLength(2);
  });

  it("compiles a custom depth material itself and leaves it the caster's", () => {
    const custom = new MeshDepthMaterial();
    const mesh = caster(new MeshStandardMaterial());
    mesh.customDepthMaterial = custom;

    const [proxy, plain] = shadowDepthProxies(stageOf(mesh, caster(new MeshStandardMaterial())), PCFShadowMap);
    expect(depthOf(proxy)).toBe(custom);
    expect(custom.userData.isWarmUpStandIn).toBeUndefined();
    expect(depthOf(plain).userData.isWarmUpStandIn).toBe(true);
  });

  it("names each stand-in by its variant and never adds it to the scene", () => {
    const scene = stageOf(caster(new MeshStandardMaterial()));
    const [proxy] = shadowDepthProxies(scene, PCFShadowMap);
    expect(proxy.userData.variant).toMatch(/^depth\|/);
    expect(proxy.parent).toBeNull();
    expect(scene.children).toHaveLength(1);
  });
});

describe("override stand-ins", () => {
  it("draws every mesh kind with the override material once", () => {
    const override = new MeshDepthMaterial();
    const instanced = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 2);
    const scene = stageOf(new Mesh(new BoxGeometry(), new MeshStandardMaterial()), new Mesh(new BoxGeometry(), new MeshBasicMaterial()), instanced);

    const proxies = overrideProxies(scene, override);
    expect(proxies).toHaveLength(2);
    expect(proxies.every((proxy) => (proxy as Mesh).material === override)).toBe(true);
  });

  it("draws a material that refuses overrides as itself", () => {
    const override = new MeshDepthMaterial();
    const own = new MeshStandardMaterial();
    own.allowOverride = false;
    const scene = stageOf(new Mesh(new BoxGeometry(), new MeshStandardMaterial()), new Mesh(new BoxGeometry(), own));

    const materials = overrideProxies(scene, override).map((proxy) => (proxy as Mesh).material);
    expect(materials).toEqual([override, own]);
  });
});

describe("transmission stand-ins", () => {
  it("are empty when nothing on the stage transmits light", () => {
    const scene = stageOf(new Mesh(new BoxGeometry(), new MeshPhysicalMaterial({ clearcoat: 1 })));
    expect(transmissionProxies(scene)).toEqual({ opaque: [], backFaces: [] });
  });

  it("draw the opaque materials once more and the double-sided glass's back faces", () => {
    const body = new MeshStandardMaterial();
    const fade = new MeshStandardMaterial({ transparent: true, opacity: 0.5 });
    const glass = new MeshPhysicalMaterial({ transmission: 1, side: DoubleSide });
    const lens = new MeshPhysicalMaterial({ transmission: 1 });
    const scene = stageOf(
      new Mesh(new BoxGeometry(), body),
      new Mesh(new BoxGeometry(), body),
      new Mesh(new BoxGeometry(), fade),
      new Mesh(new BoxGeometry(), glass),
      new Mesh(new BoxGeometry(), lens),
    );

    const { opaque, backFaces } = transmissionProxies(scene);
    expect(opaque.map((proxy) => (proxy as Mesh).material)).toEqual([body]);
    expect(backFaces.map((proxy) => (proxy as Mesh).material)).toEqual([glass]);
    expect(scene.children).toHaveLength(5);
  });
});

