import { MeshPhysicalMaterial } from "three";

/**
 * Colour-independent materials of amplifiers: glass, valve internals, ceramic sockets, meter
 * needles. Like the studio materials they never depend on the colourway, so one set serves every
 * amplifier on the page (a page-lifetime cache: GPU programs belong to a renderer and go with it).
 */
export interface AmplifierMaterials {
  /** Clear glass of meter windows. */
  glass: MeshPhysicalMaterial;
  /** Clear glass of valve envelopes, with the dark outline curved glass shows at its edges. */
  valveGlass: MeshPhysicalMaterial;
  /** Mirror-like getter flash inside the top of a valve. */
  getter: MeshPhysicalMaterial;
  /** Carbonised anode plates. */
  plate: MeshPhysicalMaterial;
  /** Mica spacers that hold the electrodes. */
  mica: MeshPhysicalMaterial;
  /** Brown phenolic valve bases. */
  bakelite: MeshPhysicalMaterial;
  /** Glazed steatite valve sockets. */
  ceramic: MeshPhysicalMaterial;
  /** Black meter needles. */
  needle: MeshPhysicalMaterial;
}

/**
 * A transmissive surface takes the alpha of what it shows: where a valve's glass stands against
 * the empty (transparent) background its pixels would vanish, reflections included. Glass adds
 * light to what is behind it, so the alpha is raised to the brightness of the reflection, which
 * keeps the glass's highlights in the cut-out.
 */
const KEEP_REFLECTION_ALPHA = `#include <opaque_fragment>
gl_FragColor.a = max( gl_FragColor.a, min( 1.0, max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) ) ) );`;

/**
 * Where a curved envelope turns away from the eye, real glass refracts the dark of the studio
 * and draws a thin darker outline: that outline is what makes a clear valve visible on a white
 * set. At grazing angles the glass darkens what it shows and turns partly opaque to match.
 */
const RIM_POWER = "2.5";
const RIM_DARKEN = "0.55";
const RIM_OUTLINE = `${KEEP_REFLECTION_ALPHA}
float rimShare = pow( 1.0 - saturate( abs( dot( geometryNormal, geometryViewDir ) ) ), ${RIM_POWER} ) * ${RIM_DARKEN};
gl_FragColor.rgb *= 1.0 - rimShare;
gl_FragColor.a = max( gl_FragColor.a, rimShare );`;

function createGlass(name: string, fragment: string): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({
    name,
    color: "#ffffff",
    metalness: 0,
    roughness: 0.04,
    transmission: 1,
    thickness: 0.0008,
    ior: 1.5,
    specularIntensity: 1,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", fragment);
  };
  material.customProgramCacheKey = () => name;
  return material;
}

let shared: AmplifierMaterials | null = null;

export function getAmplifierMaterials(): AmplifierMaterials {
  if (shared) return shared;
  shared = {
    glass: createGlass("amplifier-glass", KEEP_REFLECTION_ALPHA),
    valveGlass: createGlass("valve-glass", RIM_OUTLINE),
    getter: new MeshPhysicalMaterial({ name: "getter", color: "#a7a39c", metalness: 1, roughness: 0.14 }),
    plate: new MeshPhysicalMaterial({ name: "valve-plate", color: "#5a5b5f", metalness: 0.7, roughness: 0.46 }),
    mica: new MeshPhysicalMaterial({ name: "mica", color: "#b8b2a4", metalness: 0.2, roughness: 0.32, sheen: 0.5, sheenRoughness: 0.35, sheenColor: "#f4eee0" }),
    bakelite: new MeshPhysicalMaterial({ name: "bakelite", color: "#2b201a", roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
    ceramic: new MeshPhysicalMaterial({ name: "ceramic", color: "#e9e3d6", roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.12 }),
    needle: new MeshPhysicalMaterial({ name: "meter-needle", color: "#121212", roughness: 0.55 }),
  };
  return shared;
}
