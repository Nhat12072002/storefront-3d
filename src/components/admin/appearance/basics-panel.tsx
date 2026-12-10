"use client";

import {
  ACCENT_SWATCHES,
  applyAccent,
  applyCorners,
  applyDensity,
  applyFontPairing,
  applyGround,
  applyMode,
  buildPalette,
  CORNER_PRESETS,
  currentCorners,
  currentDensity,
  currentPairing,
  DENSITY_PRESETS,
  FONT_PAIRINGS,
  fontStack,
  GROUND_TONES,
  withAccent,
  type Appearance,
  type Hex,
  type Mode,
} from "@/domain/appearance";

import { ColorInput, EditorSection, OptionGroup, type OptionItem } from "./controls";
import type { UpdateAppearance } from "./use-appearance-draft";

const CUSTOM = "custom";

function ToneDot({ hex, ring }: { hex: Hex; ring?: Hex }) {
  return (
    <span
      className="block size-8 rounded-full border border-line-strong"
      style={{ backgroundColor: hex, boxShadow: ring ? `inset 0 0 0 6px ${hex}, inset 0 0 0 12px ${ring}` : undefined }}
    />
  );
}

const MODE_OPTIONS: readonly OptionItem<Mode>[] = [
  {
    value: "light",
    label: "Light",
    description: "Dark type on a light page.",
    visual: <span className="block h-8 rounded-xs border border-line-strong bg-[linear-gradient(90deg,#f2f1ed_0_70%,#26251e_70%)]" />,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Light type on a dark page.",
    visual: <span className="block h-8 rounded-xs border border-line-strong bg-[linear-gradient(90deg,#1a1917_0_70%,#efece4_70%)]" />,
  },
];

function cornerVisual(radius: number) {
  return (
    <span className="relative block h-8 overflow-hidden">
      <span
        className="absolute top-2 left-0 h-10 w-14 border-t-2 border-l-2 border-fg"
        style={{ borderTopLeftRadius: `${radius * 1.6}px` }}
      />
    </span>
  );
}

function densityVisual(factor: number) {
  const gap = Math.round(4 * factor);
  return (
    <span className="flex h-8 flex-col justify-center" style={{ gap }}>
      <span className="block h-0.5 w-full bg-fg/60" />
      <span className="block h-0.5 w-3/4 bg-fg/60" />
      <span className="block h-0.5 w-1/2 bg-fg/60" />
    </span>
  );
}

export interface BasicsPanelProps {
  appearance: Appearance;
  update: UpdateAppearance;
}

/**
 * Six choices that cover most stores: light or dark, the page's tone, the accent, the type, the
 * corners and the spacing. Colour choices rebuild the whole palette so every pair stays legible;
 * the Advanced tab reaches each token behind them.
 */
export function BasicsPanel({ appearance, update }: BasicsPanelProps) {
  const { mode, colors } = appearance;
  const tones = GROUND_TONES[mode];
  const groundTone = tones.find((tone) => buildPalette({ mode, ground: tone.hex, accent: colors.blueprint }).stone === colors.stone);
  const accentSwatch = ACCENT_SWATCHES.find((swatch) => withAccent(colors, swatch.hex, mode).blueprint === colors.blueprint);
  const pairing = currentPairing(appearance);

  return (
    <div className="flex flex-col gap-10">
      <EditorSection index={1} id="appearance-basics-mode" title="Light or dark" description="Flipping it rebuilds the palette from the first tone of the other side; the accent stays.">
        <OptionGroup
          legend="Mode"
          isLegendHidden
          name="appearance-mode"
          value={mode}
          options={MODE_OPTIONS}
          columns={2}
          onChange={(next) => update((current) => applyMode(current, next), "basics.mode")}
        />
      </EditorSection>

      <EditorSection
        index={2}
        id="appearance-basics-ground"
        title="Page tone"
        description="The ground every page sits on. Text, rules and fields are derived from it to stay readable."
      >
        <OptionGroup
          legend="Page tone"
          isLegendHidden
          name="appearance-ground"
          value={groundTone?.id ?? CUSTOM}
          columns={4}
          options={tones.map((tone) => ({ value: tone.id, label: tone.label, visual: <ToneDot hex={tone.hex} /> }))}
          onChange={(id) => {
            const tone = tones.find((item) => item.id === id);
            if (tone) update((current) => applyGround(current, tone.hex), "basics.ground");
          }}
        />
        <ColorInput
          label="Any tone"
          value={colors.stone}
          hint={mode === "light" ? "A light colour: the palette keeps it as the page." : "A dark colour: the palette keeps it as the page."}
          onChange={(hex) => update((current) => applyGround(current, hex), "basics.ground-custom")}
        />
      </EditorSection>

      <EditorSection
        index={3}
        id="appearance-basics-accent"
        title="Accent"
        description="Buttons, links, focus rings and marks. It is darkened or lightened just enough to pass contrast on this page."
      >
        <OptionGroup
          legend="Accent"
          isLegendHidden
          name="appearance-accent"
          value={accentSwatch?.id ?? CUSTOM}
          columns={6}
          options={ACCENT_SWATCHES.map((swatch) => ({
            value: swatch.id,
            label: swatch.label,
            visual: <ToneDot hex={withAccent(colors, swatch.hex, mode).blueprint} />,
          }))}
          onChange={(id) => {
            const swatch = ACCENT_SWATCHES.find((item) => item.id === id);
            if (swatch) update((current) => applyAccent(current, swatch.hex), "basics.accent");
          }}
        />
        <ColorInput
          label="Any accent"
          value={colors.blueprint}
          onChange={(hex) => update((current) => applyAccent(current, hex), "basics.accent-custom")}
        />
      </EditorSection>

      <EditorSection index={4} id="appearance-basics-type" title="Type" description="A display family for headlines, a text family for everything else, and a mono for labels and figures.">
        <OptionGroup
          legend="Font pairing"
          isLegendHidden
          name="appearance-fonts"
          value={pairing?.id ?? null}
          columns={2}
          options={FONT_PAIRINGS.map((item) => ({
            value: item.id,
            label: item.label,
            visual: (
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-[1.75rem] leading-none tracking-[-0.02em] text-fg" style={{ fontFamily: fontStack(item.display), fontWeight: 400 }}>
                  Aa
                </span>
                <span className="truncate text-small text-fg-muted" style={{ fontFamily: fontStack(item.text) }}>
                  Measured sound
                </span>
                <span className="text-caption text-fg-muted" style={{ fontFamily: fontStack(item.mono) }}>
                  01
                </span>
              </span>
            ),
          }))}
          onChange={(id) => {
            const item = FONT_PAIRINGS.find((candidate) => candidate.id === id);
            if (item) update((current) => applyFontPairing(current, item), "basics.fonts");
          }}
        />
      </EditorSection>

      <EditorSection index={5} id="appearance-basics-corners" title="Corners" description="Cards, fields, buttons and images. Pill buttons are set under Advanced.">
        <OptionGroup
          legend="Corners"
          isLegendHidden
          name="appearance-corners"
          value={currentCorners(appearance)}
          columns={4}
          options={CORNER_PRESETS.map((preset) => ({ value: preset.id, label: preset.label, visual: cornerVisual(preset.radiusSm) }))}
          onChange={(id) => update((current) => applyCorners(current, id), "basics.corners")}
        />
      </EditorSection>

      <EditorSection
        index={6}
        id="appearance-basics-density"
        title="Spacing"
        description="Room between sections and around the page. Buttons and fields keep their 44 px touch size."
      >
        <OptionGroup
          legend="Spacing"
          isLegendHidden
          name="appearance-density"
          value={currentDensity(appearance)}
          columns={3}
          options={DENSITY_PRESETS.map((preset) => ({ value: preset.id, label: preset.label, visual: densityVisual(preset.factor) }))}
          onChange={(id) => update((current) => applyDensity(current, id), "basics.density")}
        />
      </EditorSection>
    </div>
  );
}
