import { heightToNormalData, sampleField } from "./texture-fields";
import type { TextureRecipe } from "./texture-recipe";

/**
 * Texture recipes of the lantern's light diffuser, generated in code like the shared ones.
 *
 * - Ribs: the moulded vertical fluting of a lantern globe. A smooth diffuser band reads as
 *   painted plastic; fluting breaks the glow into fine vertical highlights the way a lit globe does.
 * - Glow: brightness up the diffuser (v runs 0 at the bottom to 1 under the cap, where the LED
 *   ring sits), so the light falls off away from its source instead of glowing flat.
 */
const RIB_WIDTH = 96;
const RIB_ROWS = 4;
/** One rib per tile: the tile length is the rib pitch around the diffuser. */
const RIB_PITCH = 0.0042;
const RIB_STRENGTH = 9;

export const DIFFUSER_RIBS: TextureRecipe = {
  key: "portable-speaker-diffuser-ribs",
  tileMetres: RIB_PITCH,
  create: () => {
    // Rounded flutes with narrow valleys between them.
    const field = sampleField(RIB_WIDTH, RIB_ROWS, (u) => Math.sqrt(Math.sin(Math.PI * u)));
    return { data: heightToNormalData(field, RIB_WIDTH, RIB_ROWS, RIB_STRENGTH), width: RIB_WIDTH, height: RIB_ROWS };
  },
};

const GLOW_ROWS = 128;
const FULL = 255;
/** Brightness at the bottom of the diffuser and of the hot band just under the cap. */
const GLOW_FLOOR = 0.42;
const GLOW_BAND = 0.86;
const GLOW_BAND_WIDTH = 0.16;

function glowAt(v: number): number {
  const rise = GLOW_FLOOR + (1 - GLOW_FLOOR) * v ** 1.6;
  const band = Math.exp(-(((v - GLOW_BAND) / GLOW_BAND_WIDTH) ** 2));
  return Math.min(1, rise * 0.82 + band * 0.24);
}

export const DIFFUSER_GLOW: TextureRecipe = {
  key: "portable-speaker-diffuser-glow",
  /** UVs of the diffuser run 0..1 up its height, so one tile spans it. */
  tileMetres: 1,
  create: () => {
    const data = new Uint8Array(GLOW_ROWS * 4);
    for (let row = 0; row < GLOW_ROWS; row += 1) {
      const value = Math.round(glowAt(row / (GLOW_ROWS - 1)) * FULL);
      data.set([value, value, value, FULL], row * 4);
    }
    return { data, width: 1, height: GLOW_ROWS };
  },
};
