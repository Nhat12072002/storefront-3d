import type { ComponentType } from "react";

import type { ProceduralFamily } from "@/lib/three/model-descriptor";

import type { ViewPresetOverrides } from "../stage/camera-fit";
import { AmplifierModel } from "./amplifier";
import { AMPLIFIER_VIEW_PRESETS } from "./amplifier/view-presets";
import { BookshelfSpeakerModel } from "./bookshelf-speaker";
import { BOOKSHELF_SPEAKER_VIEW_PRESETS } from "./bookshelf-speaker/view-presets";
import { CarryCaseModel } from "./carry-case";
import { CARRY_CASE_VIEW_PRESETS } from "./carry-case/view-presets";
import { EarbudsModel } from "./earbuds";
import { HeadphoneStandModel } from "./headphone-stand";
import { HEADPHONE_STAND_VIEW_PRESETS } from "./headphone-stand/view-presets";
import { OverEarModel } from "./over-ear";
import { PortableSpeakerModel } from "./portable-speaker";
import { PORTABLE_SPEAKER_VIEW_PRESETS } from "./portable-speaker/view-presets";
import { SoundbarModel } from "./soundbar";
import { SOUNDBAR_VIEW_PRESETS } from "./soundbar/view-presets";
import { TurntableModel } from "./turntable";
import { TURNTABLE_VIEW_PRESETS } from "./turntable/view-presets";
import type { FamilyModelProps } from "./types";

/** Model registry: procedural family → component, plus per-family camera adjustments. */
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
  // Each family keeps its camera adjustments next to its model (<family>/view-presets.ts).
  "bookshelf-speaker": BOOKSHELF_SPEAKER_VIEW_PRESETS,
  "portable-speaker": PORTABLE_SPEAKER_VIEW_PRESETS,
  soundbar: SOUNDBAR_VIEW_PRESETS,
  turntable: TURNTABLE_VIEW_PRESETS,
  amplifier: AMPLIFIER_VIEW_PRESETS,
  "headphone-stand": HEADPHONE_STAND_VIEW_PRESETS,
  "carry-case": CARRY_CASE_VIEW_PRESETS,
};

