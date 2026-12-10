"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  COLOR_VARIABLES,
  cubicBezier,
  DURATION_TOKENS,
  EASING_TOKENS,
  FONT_FAMILIES,
  generateTypeScale,
  LIMITS,
  MONO_FONT_IDS,
  RULE_WIDTHS,
  SPACE_TOKENS,
  TEXT_FONT_IDS,
  TYPE_STEP_NAMES,
  TYPE_STEPS,
  WEIGHT_TOKENS,
  type Appearance,
  type ColorToken,
  type CubicBezier,
  type DurationToken,
  type EasingToken,
  type FluidValue,
  type FontId,
  type SpaceToken,
  type TypeStep,
  type WeightToken,
} from "@/domain/appearance";
import { ColorInput, EditorSection, NumberInput, OptionGroup, RangeInput } from "./controls";
import type { UpdateAppearance } from "./use-appearance-draft";

/* Labels of every token, in the words the store's pages use. */

const COLOR_GROUPS: ReadonlyArray<{ title: string; description: string; tokens: ReadonlyArray<[ColorToken, string]> }> = [
  {
    title: "Page",
    description: "The page grounds and what is drawn on them.",
    tokens: [
      ["stone", "Page"],
      ["surface", "Raised surface and fields"],
      ["ink", "Text"],
      ["inkMuted", "Secondary text"],
      ["controlOnLight", "Field and control rules"],
    ],
  },
  {
    title: "Band",
    description: "The deepest ground: announcement bar, footer, toasts and story sections.",
    tokens: [
      ["band", "Band"],
      ["inkRaised", "Fields on the band"],
      ["paper", "Text on the band"],
      ["paperMuted", "Secondary text on the band"],
      ["controlOnDark", "Field rules on the band"],
    ],
  },
  {
    title: "Accent",
    description: "Buttons, links, focus rings, marks and the accent sections.",
    tokens: [
      ["blueprint", "Accent"],
      ["blueprintStrong", "Accent text, links and hover"],
      ["blueprintSoft", "Accent on the band"],
      ["blueprintMist", "Secondary text on the accent"],
      ["onBlueprint", "Text on the accent"],
    ],
  },
  {
    title: "Status",
    description: "Messages that confirm, warn or refuse, on the page and on the band.",
    tokens: [
      ["successOnLight", "Success"],
      ["warningOnLight", "Warning"],
      ["errorOnLight", "Error"],
      ["successOnDark", "Success on the band"],
      ["warningOnDark", "Warning on the band"],
      ["errorOnDark", "Error on the band"],
    ],
  },
];

const STEP_LABELS: Record<TypeStep, string> = {
  label: "Label",
  caption: "Caption",
  small: "Small",
  body: "Body",
  lead: "Lead",
  titleSm: "Small title",
  title: "Title",
  headline: "Headline",
  display: "Display",
  displayXl: "Display XL",
};

const WEIGHT_LABELS: Record<WeightToken, { label: string; family: "text" | "mono" | "display" }> = {
  body: { label: "Body text", family: "text" },
  medium: { label: "Emphasis and buttons", family: "text" },
  label: { label: "Mono labels", family: "mono" },
  headline: { label: "Headlines", family: "display" },
  display: { label: "Display", family: "display" },
  displayXl: { label: "Display XL", family: "display" },
};

const SPACE_LABELS: Record<SpaceToken, { label: string; hint: string }> = {
  margin: { label: "Page margin", hint: "Between the screen's edge and the content." },
  gutter: { label: "Gutter", hint: "Between the columns of a grid." },
  section: { label: "Section spacing", hint: "Between the large sections of a page." },
  sectionSm: { label: "Small section spacing", hint: "Between the parts of a section." },
};

const DURATION_LABELS: Record<DurationToken, string> = {
  fast: "Fast (hover, press)",
  base: "Base (most transitions)",
  slow: "Slow (drawers, panels)",
  reveal: "Reveal (content entering)",
  draw: "Draw (rules and outlines)",
};

const EASING_LABELS: Record<EasingToken, string> = {
  standard: "Standard",
  out: "Out (entering)",
  in: "In (leaving)",
  inOut: "In and out",
  draw: "Draw",
};

const EASING_POINT_LABELS = ["x1", "y1", "x2", "y2"] as const;
const EASING_LIMITS = [
  { min: 0, max: 1 },
  { min: -1, max: 2 },
  { min: 0, max: 1 },
  { min: -1, max: 2 },
] as const;

/** Small-screen and wide-screen values stay in order: moving one past the other moves both. */
function setFluid(value: FluidValue, edge: "min" | "max", next: number): FluidValue {
  return edge === "min" ? { min: next, max: Math.max(next, value.max) } : { min: Math.min(value.min, next), max: next };
}

function familyLabel(id: FontId): string {
  const family = FONT_FAMILIES[id];
  return `${family.label} (${family.kind}, ${family.weights[0]}–${family.weights[1]})`;
}

function EasingCurve({ curve }: { curve: CubicBezier }) {
  const [x1, y1, x2, y2] = curve;
  // Drawn in a 48 px box with room above and below for overshoot.
  const toY = (y: number) => 40 - y * 32;
  return (
    <svg viewBox="0 0 48 48" className="size-12 shrink-0 text-fg" aria-hidden="true">
      <rect x="0.5" y="8.5" width="47" height="32" fill="none" className="stroke-line" />
      <path d={`M0 ${toY(0)} C ${x1 * 48} ${toY(y1)} ${x2 * 48} ${toY(y2)} 48 ${toY(1)}`} fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

interface GroupProps {
  id: string;
  title: string;
  /** What the group holds now, beside its title while it is closed. */
  summary: string;
  isOpen?: boolean;
  children: ReactNode;
}

/** A closed group of tokens: the panel lists seven of them without scrolling forever. */
function Group({ id, title, summary, isOpen, children }: GroupProps) {
  return (
    <details id={id} open={isOpen || undefined} className="group/token border-t border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-4 py-4 transition-colors duration-base hover:text-accent [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-4">
          <span className="text-body font-medium">{title}</span>
          <span className="truncate type-label text-fg-muted">{summary}</span>
        </span>
        <span aria-hidden="true" className="relative size-4 shrink-0">
          <span className="absolute inset-x-0 top-1/2 h-px bg-current" />
          <span className="absolute inset-y-0 left-1/2 w-px bg-current transition-transform duration-slow ease-out group-open/token:scale-y-0" />
        </span>
      </summary>
      <div className="flex flex-col gap-8 pt-2 pb-10">{children}</div>
    </details>
  );
}

export interface AdvancedPanelProps {
  appearance: Appearance;
  update: UpdateAppearance;
}

/** Every token, grouped as the CSS groups them. Each change shows in the preview at once. */
export function AdvancedPanel({ appearance, update }: AdvancedPanelProps) {
  return (
    <div className="border-b border-line">
      <ColorGroup appearance={appearance} update={update} />
      <LineGroup appearance={appearance} update={update} />
      <TypeGroup appearance={appearance} update={update} />
      <ShapeGroup appearance={appearance} update={update} />
      <SpaceGroup appearance={appearance} update={update} />
      <MotionGroup appearance={appearance} update={update} />
      <StageGroup appearance={appearance} update={update} />
    </div>
  );
}

function ColorGroup({ appearance, update }: AdvancedPanelProps) {
  const setColor = (token: ColorToken, hex: Appearance["colors"][ColorToken]) =>
    update((current) => ({ ...current, colors: { ...current.colors, [token]: hex } }), `colors.${token}`);
  return (
    <Group id="appearance-colors" title="Colours" summary={`${Object.keys(appearance.colors).length} tokens`} isOpen>
      {COLOR_GROUPS.map((group, index) => (
        <EditorSection key={group.title} index={index + 1} id={`appearance-colors-${group.title.toLowerCase()}`} title={group.title} description={group.description}>
          <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
            {group.tokens.map(([token, label]) => (
              <ColorInput
                key={token}
                label={label}
                token={COLOR_VARIABLES[token]}
                value={appearance.colors[token]}
                onChange={(hex) => setColor(token, hex)}
              />
            ))}
          </div>
        </EditorSection>
      ))}
    </Group>
  );
}

function LineGroup({ appearance, update }: AdvancedPanelProps) {
  const { lines } = appearance;
  return (
    <Group id="appearance-lines" title="Rules" summary={`${lines.subtle}% · ${lines.strong}% · ${lines.width} px`}>
      <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
        <RangeInput
          label="Hairlines"
          hint="How much of the text colour a hairline carries."
          value={lines.subtle}
          min={LIMITS.lineSubtle.min}
          max={LIMITS.lineSubtle.max}
          step={1}
          format={(value) => `${value}%`}
          onChange={(value) => update((current) => ({ ...current, lines: { ...current.lines, subtle: value } }), "lines.subtle")}
        />
        <RangeInput
          label="Strong rules"
          hint="Headers, table heads and the frames of chosen items."
          value={lines.strong}
          min={LIMITS.lineStrong.min}
          max={LIMITS.lineStrong.max}
          step={1}
          format={(value) => `${value}%`}
          onChange={(value) => update((current) => ({ ...current, lines: { ...current.lines, strong: value } }), "lines.strong")}
        />
      </div>
      <OptionGroup
        legend="Rule width"
        hint="Every border of the store."
        name="appearance-rule-width"
        value={String(lines.width)}
        columns={3}
        options={RULE_WIDTHS.map((width) => ({
          value: String(width),
          label: `${width} px`,
          visual: <span className="block h-4 border-b border-fg" style={{ borderBottomWidth: `${width}px` }} />,
        }))}
        onChange={(value) => {
          const width = RULE_WIDTHS.find((candidate) => String(candidate) === value);
          if (width !== undefined) update((current) => ({ ...current, lines: { ...current.lines, width } }), "lines.width");
        }}
      />
    </Group>
  );
}

function TypeGroup({ appearance, update }: AdvancedPanelProps) {
  const { type } = appearance;
  const [scale, setScale] = useState({ baseRem: type.steps.body.max, ratio: 1.25, mobileRatio: 1.18 });

  const setFamily = (role: "display" | "text" | "mono", id: FontId) =>
    update((current) => ({ ...current, type: { ...current.type, [role]: id } }), `type.${role}`);
  const setStep = (step: TypeStep, patch: Partial<Appearance["type"]["steps"][TypeStep]>) =>
    update(
      (current) => {
        const value = { ...current.type.steps[step], ...patch };
        if (patch.min !== undefined) value.max = Math.max(value.max, patch.min);
        if (patch.max !== undefined) value.min = Math.min(value.min, patch.max);
        return { ...current, type: { ...current.type, steps: { ...current.type.steps, [step]: value } } };
      },
      `type.steps.${step}.${Object.keys(patch).join()}`,
    );
  const setWeight = (token: WeightToken, weight: number) =>
    update((current) => ({ ...current, type: { ...current.type, weights: { ...current.type.weights, [token]: weight } } }), `type.weights.${token}`);

  return (
    <Group id="appearance-type" title="Typography" summary={`${FONT_FAMILIES[type.display].label} · ${FONT_FAMILIES[type.text].label} · ${FONT_FAMILIES[type.mono].label}`}>
      <EditorSection index={1} id="appearance-type-families" title="Families" description="Every family is served by the store itself; the ones not in use are never downloaded by visitors.">
        <div className="grid gap-x-5 gap-y-6 sm:grid-cols-3">
          {(
            [
              ["display", "Display", TEXT_FONT_IDS],
              ["text", "Text", TEXT_FONT_IDS],
              ["mono", "Mono", MONO_FONT_IDS],
            ] as const
          ).map(([role, label, ids]) => (
            <Field key={role} label={label}>
              <Select value={type[role]} onChange={(event) => setFamily(role, event.target.value as FontId)}>
                {ids.map((id) => (
                  <option key={id} value={id}>
                    {familyLabel(id)}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </div>
      </EditorSection>

      <EditorSection
        index={2}
        id="appearance-type-scale"
        title="Scale"
        description="Sizes from a ratio: body text on a wide screen, and how much each step grows on a wide screen and on a phone. Line heights and tracking stay."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isMagnetic={false}
            onClick={() => update((current) => ({ ...current, type: { ...current.type, steps: generateTypeScale(scale, current.type.steps) } }), "type.scale")}
          >
            Apply scale
          </Button>
        }
      >
        <div className="grid gap-x-5 gap-y-6 sm:grid-cols-3">
          <NumberInput label="Body size" unit="rem" min={0.875} max={1.25} step={0.0625} value={scale.baseRem} onChange={(baseRem) => setScale({ ...scale, baseRem })} />
          <NumberInput label="Ratio, wide" min={1.05} max={1.6} step={0.01} value={scale.ratio} onChange={(ratio) => setScale({ ...scale, ratio })} />
          <NumberInput label="Ratio, phone" min={1.05} max={1.4} step={0.01} value={scale.mobileRatio} onChange={(mobileRatio) => setScale({ ...scale, mobileRatio })} />
        </div>
      </EditorSection>

      <EditorSection index={3} id="appearance-type-steps" title="Steps" description="Each size on a 390 px phone and on a 1440 px screen; between them it grows with the window.">
        <div className="flex flex-col">
          {TYPE_STEPS.map((step) => {
            const value = type.steps[step];
            return (
              <div
                key={step}
                role="group"
                aria-labelledby={`appearance-step-${step}`}
                className="grid gap-x-4 gap-y-3 border-t border-line py-4 first:border-t-0 first:pt-0 sm:grid-cols-[8rem_repeat(4,minmax(0,1fr))]"
              >
                <span className="flex flex-col gap-0.5 sm:pt-8">
                  <span id={`appearance-step-${step}`} className="text-small font-medium text-fg">
                    {STEP_LABELS[step]}
                  </span>
                  <span className="type-label text-fg-muted normal-case">--text-{TYPE_STEP_NAMES[step]}</span>
                </span>
                <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:contents">
                  <NumberInput label="Phone" unit="rem" min={LIMITS.typeSize.min} max={LIMITS.typeSize.max} step={0.0625} value={value.min} onChange={(min) => setStep(step, { min })} />
                  <NumberInput label="Wide" unit="rem" min={LIMITS.typeSize.min} max={LIMITS.typeSize.max} step={0.0625} value={value.max} onChange={(max) => setStep(step, { max })} />
                  <NumberInput label="Line height" min={LIMITS.lineHeight.min} max={LIMITS.lineHeight.max} step={0.01} value={value.lineHeight} onChange={(lineHeight) => setStep(step, { lineHeight })} />
                  <NumberInput label="Tracking" unit="em" min={LIMITS.tracking.min} max={LIMITS.tracking.max} step={0.001} value={value.tracking} onChange={(tracking) => setStep(step, { tracking })} />
                </div>
              </div>
            );
          })}
        </div>
      </EditorSection>

      <EditorSection index={4} id="appearance-type-weights" title="Weights" description="A family that cannot draw a weight uses its nearest one.">
        <div className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3">
          {WEIGHT_TOKENS.map((token) => {
            const { label, family } = WEIGHT_LABELS[token];
            const [lightest, heaviest] = FONT_FAMILIES[type[family]].weights;
            return (
              <NumberInput
                key={token}
                label={label}
                hint={`${FONT_FAMILIES[type[family]].label}: ${lightest}–${heaviest}`}
                min={LIMITS.weight.min}
                max={LIMITS.weight.max}
                step={10}
                isInteger
                value={type.weights[token]}
                onChange={(weight) => setWeight(token, weight)}
              />
            );
          })}
        </div>
      </EditorSection>

      <EditorSection index={5} id="appearance-type-labels" title="Labels" description="The mono labels on sheets, badges and breadcrumbs.">
        <OptionGroup
          legend="Letter case"
          name="appearance-label-case"
          value={type.labelCase}
          columns={2}
          options={[
            { value: "upper", label: "Capitals", visual: <span className="font-mono text-caption tracking-[0.08em] uppercase">Sheet 02</span> },
            { value: "none", label: "As written", visual: <span className="font-mono text-caption tracking-[0.04em]">Sheet 02</span> },
          ]}
          onChange={(labelCase) => update((current) => ({ ...current, type: { ...current.type, labelCase } }), "type.labelCase")}
        />
      </EditorSection>
    </Group>
  );
}

function ShapeGroup({ appearance, update }: AdvancedPanelProps) {
  const { shape } = appearance;
  const setShape = (patch: Partial<Appearance["shape"]>, source: string) =>
    update((current) => ({ ...current, shape: { ...current.shape, ...patch } }), `shape.${source}`);
  return (
    <Group id="appearance-shape" title="Shape" summary={`${shape.radiusXs} / ${shape.radiusSm} px · ${shape.button} buttons · ${shape.field} fields`}>
      <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
        <NumberInput
          label="Small radius"
          hint="Buttons, fields, chips and cards."
          unit="px"
          min={LIMITS.radiusXs.min}
          max={LIMITS.radiusXs.max}
          step={1}
          value={shape.radiusXs}
          onChange={(radiusXs) => setShape({ radiusXs }, "radiusXs")}
        />
        <NumberInput
          label="Large radius"
          hint="Images, panels and dialogs."
          unit="px"
          min={LIMITS.radiusSm.min}
          max={LIMITS.radiusSm.max}
          step={1}
          value={shape.radiusSm}
          onChange={(radiusSm) => setShape({ radiusSm }, "radiusSm")}
        />
      </div>
      <OptionGroup
        legend="Buttons"
        name="appearance-button-shape"
        value={shape.button}
        columns={2}
        options={[
          { value: "corner", label: "Small radius", visual: <span className="block h-6 w-20 rounded-xs bg-fg" /> },
          { value: "pill", label: "Pill", visual: <span className="block h-6 w-20 rounded-full bg-fg" /> },
        ]}
        onChange={(button) => setShape({ button }, "button")}
      />
      <OptionGroup
        legend="Fields"
        name="appearance-field-style"
        value={shape.field}
        columns={2}
        options={[
          { value: "filled", label: "Filled", description: "A tinted box with a rule along its foot.", visual: <span className="block h-6 border-b border-fg bg-fg/10" /> },
          { value: "outlined", label: "Outlined", description: "Rules all round on the page's own ground.", visual: <span className="block h-6 border border-fg" /> },
        ]}
        onChange={(field) => setShape({ field }, "field")}
      />
    </Group>
  );
}

function SpaceGroup({ appearance, update }: AdvancedPanelProps) {
  const { space } = appearance;
  const setSpace = (token: SpaceToken, edge: "min" | "max", value: number) =>
    update((current) => ({ ...current, space: { ...current.space, [token]: setFluid(current.space[token], edge, value) } }), `space.${token}.${edge}`);
  return (
    <Group id="appearance-space" title="Spacing" summary={`Margin ${space.margin.min}–${space.margin.max} rem · page ${space.page} rem`}>
      <div className="flex flex-col">
        {SPACE_TOKENS.map((token) => (
          <div
            key={token}
            role="group"
            aria-labelledby={`appearance-space-${token}`}
            className="grid gap-x-4 gap-y-3 border-t border-line py-4 first:border-t-0 first:pt-0 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]"
          >
            <span className="flex flex-col gap-0.5 sm:pt-8">
              <span id={`appearance-space-${token}`} className="text-small font-medium text-fg">
                {SPACE_LABELS[token].label}
              </span>
              <span className="text-caption text-fg-muted">{SPACE_LABELS[token].hint}</span>
            </span>
            <div className="grid grid-cols-2 gap-x-4 sm:contents">
              <NumberInput label="Phone" unit="rem" min={LIMITS.space.min} max={LIMITS.space.max} step={0.125} value={space[token].min} onChange={(value) => setSpace(token, "min", value)} />
              <NumberInput label="Wide" unit="rem" min={LIMITS.space.min} max={LIMITS.space.max} step={0.125} value={space[token].max} onChange={(value) => setSpace(token, "max", value)} />
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
        <NumberInput
          label="Header height"
          unit="rem"
          min={LIMITS.header.min}
          max={LIMITS.header.max}
          step={0.125}
          value={space.header}
          onChange={(header) => update((current) => ({ ...current, space: { ...current.space, header } }), "space.header")}
        />
        <NumberInput
          label="Widest page"
          hint="Content stops growing past this width."
          unit="rem"
          min={LIMITS.page.min}
          max={LIMITS.page.max}
          step={1}
          value={space.page}
          onChange={(page) => update((current) => ({ ...current, space: { ...current.space, page } }), "space.page")}
        />
      </div>
    </Group>
  );
}

function MotionGroup({ appearance, update }: AdvancedPanelProps) {
  const { motion } = appearance;
  const setDuration = (token: DurationToken, value: number) =>
    update((current) => ({ ...current, motion: { ...current.motion, durations: { ...current.motion.durations, [token]: value } } }), `motion.durations.${token}`);
  const setEasing = (token: EasingToken, index: number, value: number) =>
    update((current) => {
      const curve = [...current.motion.easings[token]] as CubicBezier;
      curve[index] = value;
      return { ...current, motion: { ...current.motion, easings: { ...current.motion.easings, [token]: curve } } };
    }, `motion.easings.${token}.${index}`);
  return (
    <Group id="appearance-motion" title="Motion" summary={`${motion.durations.base} ms base${motion.reduceEffects ? " · reduced" : ""}`}>
      <Switch
        label="Reduce motion for every visitor"
        checked={motion.reduceEffects}
        onChange={(event) => {
          const reduceEffects = event.target.checked;
          update((current) => ({ ...current, motion: { ...current.motion, reduceEffects } }), "motion.reduce");
        }}
      />
      <p className="-mt-6 max-w-[56ch] text-caption text-fg-muted">
        The store then moves as it does for a visitor whose device asks for less motion: no intro, no parallax, fades
        instead of slides. Visitors who ask for less motion always get it.
      </p>
      <EditorSection index={1} id="appearance-motion-durations" title="Durations">
        <div className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3">
          {DURATION_TOKENS.map((token) => (
            <NumberInput
              key={token}
              label={DURATION_LABELS[token]}
              unit="ms"
              min={LIMITS.duration.min}
              max={LIMITS.duration.max}
              step={10}
              isInteger
              value={motion.durations[token]}
              onChange={(value) => setDuration(token, value)}
            />
          ))}
        </div>
      </EditorSection>
      <EditorSection index={2} id="appearance-motion-easings" title="Easing curves" description="Cubic Bézier control points, as in CSS.">
        <div className="flex flex-col">
          {EASING_TOKENS.map((token) => (
            <div
              key={token}
              role="group"
              aria-labelledby={`appearance-easing-${token}`}
              className="flex flex-col gap-3 border-t border-line py-4 first:border-t-0 first:pt-0"
            >
              <span className="flex items-center gap-3">
                <EasingCurve curve={motion.easings[token]} />
                <span className="flex flex-col gap-0.5">
                  <span id={`appearance-easing-${token}`} className="text-small font-medium text-fg">
                    {EASING_LABELS[token]}
                  </span>
                  <span className="type-label text-fg-muted normal-case">{cubicBezier(motion.easings[token])}</span>
                </span>
              </span>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                {EASING_POINT_LABELS.map((point, index) => (
                  <NumberInput
                    key={point}
                    label={point}
                    min={EASING_LIMITS[index].min}
                    max={EASING_LIMITS[index].max}
                    step={0.01}
                    value={motion.easings[token][index]}
                    onChange={(value) => setEasing(token, index, value)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </EditorSection>
    </Group>
  );
}

function StageGroup({ appearance, update }: AdvancedPanelProps) {
  const { stage } = appearance;
  return (
    <Group id="appearance-stage" title="3D stage" summary={`Shadow ${stage.shadow}× · light ${stage.exposure}×`}>
      <p className="max-w-[56ch] text-small text-fg-muted">
        The studio that turns products on the product pages. A dark ground wants a lighter shadow and a brighter key light,
        so the product does not sink into it.
      </p>
      <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
        <RangeInput
          label="Contact shadow"
          value={stage.shadow}
          min={LIMITS.stageShadow.min}
          max={LIMITS.stageShadow.max}
          step={0.05}
          format={(value) => `${value.toFixed(2)}×`}
          onChange={(shadow) => update((current) => ({ ...current, stage: { ...current.stage, shadow } }), "stage.shadow")}
        />
        <RangeInput
          label="Key light"
          value={stage.exposure}
          min={LIMITS.stageExposure.min}
          max={LIMITS.stageExposure.max}
          step={0.02}
          format={(value) => `${value.toFixed(2)}×`}
          onChange={(exposure) => update((current) => ({ ...current, stage: { ...current.stage, exposure } }), "stage.exposure")}
        />
      </div>
    </Group>
  );
}

