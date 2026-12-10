/**
 * Construction of each loudspeaker format, in metres. Proportions follow measured two- and
 * three-way speakers of the same class: 18–22 mm baffles, a shallow chamfer round the baffle
 * face, drivers stacked under the tweeter with a few millimetres between frames.
 *
 * Material roles say which colourway slot a part takes:
 * - bookshelf: contrasting baffle (accent) with detail-coloured trim rings;
 * - monitor: baffle and moulded waveguide in one finish (accent), detail only on the status light;
 * - tower: veneer or lacquer all round (the baffle is body) with metal faceplates (accent).
 *
 * Bookshelf trim rings are anodised aluminium in the detail colour; the badge under the drivers
 * (bookshelf) or near the foot (tower) is the same metal. The monitor carries no badge, only a
 * status light in the detail colour.
 */
export type DriverKind = "tweeter" | "midrange" | "woofer";
export type MaterialRole = "body" | "accent" | "detail";

export interface FormatSpec {
  /** Radius of the box edges that run front to back. */
  edgeRadius: number;
  /** Round-over where the back panel meets the sides. */
  backRadius: number;
  baffleThickness: number;
  /** How far the chamfer reaches into the baffle face, and how deep it cuts. */
  chamferInset: number;
  chamferDepth: number;
  /** Feet or plinth under the box. */
  stand: "pads" | "plinth";
  standHeight: number;
  /** Space between the chamfer and the top driver, and from the frames to the sides. */
  topMargin: number;
  sideMargin: number;
  /** Nominal frame radius per driver kind (fitted to the baffle width). */
  driverRadius: Record<Exclude<DriverKind, "tweeter">, number>;
  waveguideRadius: number;
  /** Space between consecutive driver frames, top to bottom. */
  driverGaps: readonly number[];
  port: "rear" | "front-slot";
  /** Rear port height as a share of the cabinet height (from the centre). */
  rearPortShare: number;
  rearPortRadius: number;
  portSlot: { halfWidth: number; halfHeight: number; gap: number };
  /** Gap between the two speakers of a pair, as a share of the cabinet width. */
  pairGap: number;
  toeIn: number;
  activeSides: ReadonlyArray<"left" | "right">;
  roles: { baffle: MaterialRole; waveguide: MaterialRole; trim: MaterialRole };
  /** Metal name badge on the baffle: under the lowest driver, near the foot, or none. */
  badge: "under-drivers" | "foot" | null;
  /** Status light on the baffle of an active speaker. */
  statusLight: boolean;
}

const DEG = Math.PI / 180;

export const FORMAT_SPECS: Record<"bookshelf" | "monitor" | "tower", FormatSpec> = {
  bookshelf: {
    edgeRadius: 0.006,
    backRadius: 0.004,
    baffleThickness: 0.018,
    chamferInset: 0.0075,
    chamferDepth: 0.005,
    stand: "pads",
    standHeight: 0.006,
    topMargin: 0.016,
    sideMargin: 0.0075,
    driverRadius: { midrange: 0.066, woofer: 0.07 },
    waveguideRadius: 0.033,
    driverGaps: [0.009],
    port: "rear",
    rearPortShare: 0.22,
    rearPortRadius: 0.02,
    portSlot: { halfWidth: 0.05, halfHeight: 0.0065, gap: 0.006 },
    pairGap: 0.5,
    toeIn: 4 * DEG,
    activeSides: ["left"],
    roles: { baffle: "accent", waveguide: "accent", trim: "detail" },
    badge: "under-drivers",
    statusLight: false,
  },
  monitor: {
    edgeRadius: 0.0035,
    backRadius: 0.003,
    baffleThickness: 0.022,
    chamferInset: 0.006,
    chamferDepth: 0.006,
    stand: "pads",
    standHeight: 0.007,
    topMargin: 0.011,
    sideMargin: 0.009,
    driverRadius: { midrange: 0.062, woofer: 0.066 },
    waveguideRadius: 0.039,
    driverGaps: [0.006],
    port: "front-slot",
    rearPortShare: 0.2,
    rearPortRadius: 0.018,
    portSlot: { halfWidth: 0.052, halfHeight: 0.0065, gap: 0.007 },
    pairGap: 0.5,
    toeIn: 4 * DEG,
    activeSides: ["left", "right"],
    roles: { baffle: "accent", waveguide: "accent", trim: "accent" },
    badge: null,
    statusLight: true,
  },
  tower: {
    edgeRadius: 0.008,
    backRadius: 0.005,
    baffleThickness: 0.022,
    chamferInset: 0.009,
    chamferDepth: 0.006,
    stand: "plinth",
    standHeight: 0.04,
    topMargin: 0.034,
    sideMargin: 0.008,
    driverRadius: { midrange: 0.07, woofer: 0.1 },
    waveguideRadius: 0.036,
    driverGaps: [0.011, 0.016],
    port: "rear",
    rearPortShare: 0.3,
    rearPortRadius: 0.026,
    portSlot: { halfWidth: 0.06, halfHeight: 0.008, gap: 0.01 },
    pairGap: 0.6,
    toeIn: 4 * DEG,
    activeSides: [],
    roles: { baffle: "body", waveguide: "accent", trim: "accent" },
    badge: "foot",
    statusLight: false,
  },
};
