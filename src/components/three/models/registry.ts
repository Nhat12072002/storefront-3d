import type { ComponentType } from "react";

import type { ProceduralFamily } from "@/lib/three/model-descriptor";

import type { ViewPresetOverrides } from "../stage/camera-fit";
import { AmplifierModel } from "./amplifier";
import { BookshelfSpeakerModel } from "./bookshelf-speaker";
import { CarryCaseModel } from "./carry-case";
import { EarbudsModel } from "./earbuds";
import { HeadphoneStandModel } from "./headphone-stand";
import { OverEarModel } from "./over-ear";
import { PortableSpeakerModel } from "./portable-speaker";
import { SoundbarModel } from "./soundbar";
import { TurntableModel } from "./turntable";
import type { FamilyModelProps } from "./types";

/**
 * Model registry: procedural family → component, plus per-family camera adjustments.
 * Families marked PLACEHOLDER in their file are rounded volumes waiting for a modelled version.
 */
export const FAMILY_COMPONENTS: { [F in ProceduralFamily]: ComponentType<FamilyModelProps<F>> } = {
  "over-ear": OverEarModel,
  earbuds: EarbudsModel,
  "bookshelf-speaker": BookshelfSpeakerModel,
  "portable-speaker": PortableSpeakerModel,
  soundbar: SoundbarModel,
  turntable: TurntableModel,
  amplifier: AmplifierModel,
  "headphone-stand": HeadphoneStandModel,
  "carry-case": CarryCaseModel,
};

/** Camera view adjustments per family (merged over DEFAULT_VIEW_PRESETS). */
export const FAMILY_VIEW_PRESETS: Partial<Record<ProceduralFamily, ViewPresetOverrides>> = {
  earbuds: {
    hero: { azimuth: 16, elevation: 14, fill: 0.8 },
    angle: { azimuth: 44, elevation: 30, fill: 0.8 },
    side: { azimuth: 88, elevation: 10, fill: 0.78 },
    detail: { azimuth: 30, elevation: 22, fill: 0.9 },
  },
};

