"use client";

import { Eye } from "lucide-react";
import { useId, useState } from "react";

import { ColorInput, EditorSection, NumberInput, OptionGroup } from "@/components/admin/appearance/controls";
import { StatusBadge } from "@/components/admin/kit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Appearance } from "@/domain/appearance";
import {
  currentOrNextWindow,
  EFFECT_KINDS,
  EFFECT_LABELS,
  effectInk,
  OPT_IN_PAGE_GROUPS,
  PAGE_GROUP_LABELS,
  PAGE_GROUPS,
  SEASON_INFO,
  SEASON_LIMITS,
  seasonAccent,
  type CalendarDate,
  type Intensity,
  type ScheduleMode,
  type Season,
  type SeasonId,
} from "@/domain/seasons";
import { cn, padFigure } from "@/lib/utils";

import { EffectGlyph } from "./effect-glyph";
import { EffectPreview } from "./effect-preview";
import { formatLongDay, formatRange } from "./season-format";

const MODE_LABELS: Record<ScheduleMode, string> = { auto: "By date", on: "Always on", off: "Off" };

const INTENSITY_OPTIONS: ReadonlyArray<{ value: Intensity; label: string; description: string }> = [
  { value: "subtle", label: "Subtle", description: "A few shapes, at the edge of notice." },
  { value: "lively", label: "Lively", description: "Enough to feel the season." },
  { value: "festive", label: "Festive", description: "The most the store draws." },
];

export interface SeasonCardProps {
  id: SeasonId;
  index: number;
  season: Season;
  appearance: Appearance;
  today: CalendarDate;
  /** Problems keyed by the path inside the season ("ribbon.text"), shown after a save was tried. */
  errors: Readonly<Record<string, readonly string[]>>;
  /** It differs from the saved season. */
  isEdited: boolean;
  /** It is the season the store shows today, with these settings. */
  isShowing: boolean;
  /**
   * The id of the note saying why the settings cannot be changed (view only), or null when they can.
   * Locked settings still show their values; the preview stays, since it changes nothing.
   */
  lockedBy: string | null;
  onChange: (next: Season) => void;
  onPreview: () => void;
}

/**
 * One season, folded to a line (its drawing, name, schedule and next window) that opens to its
 * settings: when, where, the effect with a live sample on the store's ground, the ribbon and the
 * accent. Native <details>, so it opens from the keyboard and find-in-page reaches its fields.
 */
export function SeasonCard({ id, index, season, appearance, today, errors, isEdited, isShowing, lockedBy, onChange, onPreview }: SeasonCardProps) {
  const uid = useId();
  // Both columns of settings are fieldsets: disabled together when view only, the preview left out.
  const locked = { disabled: lockedBy !== null, "aria-describedby": lockedBy ?? undefined };
  const [isOpen, setIsOpen] = useState(false);
  const info = SEASON_INFO[id];
  const next = currentOrNextWindow(id, season, today);
  const ground = appearance.colors.stone;
  const ink = effectInk(season.tint, ground);
  const accent = season.accent.enabled ? seasonAccent(appearance, season.accent.color) : null;
  const set = <K extends keyof Season>(key: K, value: Season[K]) => onChange({ ...season, [key]: value });
  const setRibbon = (change: Partial<Season["ribbon"]>) => set("ribbon", { ...season.ribbon, ...change });
  const error = (path: string) => errors[path]?.[0] ?? null;
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <details
      id={`season-${id}`}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
      className="group/season border-t border-line"
    >
      <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-5 transition-colors duration-base hover:text-accent sm:gap-x-6 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-4">
          <span className="type-label type-figure text-fg-muted">{padFigure(index)}</span>
          <EffectGlyph kind={season.effect} className={cn("size-9", season.mode === "off" ? "text-fg-muted" : "text-accent")} />
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-title-sm">{info.name}</span>
          <span className="text-small text-fg-muted">{info.anchor}</span>
        </span>
        <span aria-hidden="true" className="relative size-4 shrink-0">
          <span className="absolute inset-x-0 top-1/2 h-px bg-current" />
          <span className="absolute inset-y-0 left-1/2 w-px bg-current transition-transform duration-slow ease-out group-open/season:scale-y-0" />
        </span>
        <span className="col-span-3 flex flex-wrap items-center gap-x-4 gap-y-1 sm:col-span-2 sm:col-start-2">
          {isShowing ? <StatusBadge tone="positive">Showing now</StatusBadge> : null}
          <StatusBadge tone={season.mode === "on" ? "accent" : "neutral"}>{MODE_LABELS[season.mode]}</StatusBadge>
          {season.mode === "auto" ? (
            <span className="type-label type-figure text-fg-muted normal-case">{formatRange(next.start, next.end)}</span>
          ) : null}
          {isEdited ? (
            <span className="inline-flex items-center gap-2 type-label text-fg-muted">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-line" />
              Edited
            </span>
          ) : null}
          {hasErrors ? <StatusBadge tone="error">Needs a fix</StatusBadge> : null}
        </span>
      </summary>

      <div className="grid gap-x-12 gap-y-10 pt-2 pb-12 lg:grid-cols-2">
        <fieldset {...locked} className="flex min-w-0 flex-col gap-10">
          <EditorSection
            index={1}
            id={`${uid}-when`}
            title="When"
            description={
              <>
                {info.description} Each year it follows the holiday; you can also switch it on now, whatever the date, or
                off.
              </>
            }
          >
            <OptionGroup
              legend="Schedule"
              name={`${uid}-mode`}
              value={season.mode}
              columns={3}
              onChange={(mode) => set("mode", mode)}
              options={[
                { value: "auto", label: "By date", description: "Every year, in its window." },
                { value: "on", label: "Always on", description: "From now until you change it." },
                { value: "off", label: "Off", description: "Never shows." },
              ]}
            />
            {season.mode === "auto" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <NumberInput
                  label="Starts before the holiday"
                  value={season.leadDays}
                  min={SEASON_LIMITS.leadDays.min}
                  max={SEASON_LIMITS.leadDays.max}
                  step={1}
                  unit="days"
                  isInteger
                  onChange={(value) => set("leadDays", value)}
                />
                <NumberInput
                  label="Lasts after the holiday"
                  value={season.lagDays}
                  min={SEASON_LIMITS.lagDays.min}
                  max={SEASON_LIMITS.lagDays.max}
                  step={1}
                  unit="days"
                  isInteger
                  onChange={(value) => set("lagDays", value)}
                />
              </div>
            ) : null}
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-l border-accent-line pl-4 text-small">
              <dt className="text-fg-muted">{next.anchor.year === today.year ? "This year" : "Next"}</dt>
              <dd className="text-fg">{formatLongDay(next.anchor)}</dd>
              <dt className="text-fg-muted">Window</dt>
              <dd className="text-fg">
                {formatRange(next.start, next.end)}
                {season.mode === "auto" ? null : <span className="text-fg-muted"> (not followed while it is {MODE_LABELS[season.mode].toLowerCase()})</span>}
              </dd>
            </dl>
          </EditorSection>

          <EditorSection
            index={2}
            id={`${uid}-where`}
            title="Where"
            description="The pages it shows on. Checkout and the admin are for work: they stay out unless you add them, and then show the effect only."
          >
            <fieldset className="grid gap-x-6 sm:grid-cols-2">
              <legend className="sr-only">Pages</legend>
              {PAGE_GROUPS.map((group) => (
                <Checkbox
                  key={group}
                  label={PAGE_GROUP_LABELS[group]}
                  description={OPT_IN_PAGE_GROUPS.includes(group) ? "Effect only, off unless added." : undefined}
                  checked={season.pages[group]}
                  onChange={(event) => set("pages", { ...season.pages, [group]: event.target.checked })}
                />
              ))}
            </fieldset>
            {error("pages") ? <p className="text-small text-error">{error("pages")}</p> : null}
          </EditorSection>
        </fieldset>

        <fieldset {...locked} className="flex min-w-0 flex-col gap-10">
          <EditorSection index={3} id={`${uid}-effect`} title="Effect" description="Drawn on one layer over the page, in the store's hairline, and only while the season shows.">
            <OptionGroup
              legend="Drawing"
              name={`${uid}-effect-kind`}
              value={season.effect}
              columns={4}
              onChange={(effect) => set("effect", effect)}
              options={EFFECT_KINDS.map((kind) => ({
                value: kind,
                label: EFFECT_LABELS[kind],
                visual: <EffectGlyph kind={kind} className="size-7 text-fg" />,
              }))}
            />
            <OptionGroup
              legend="Intensity"
              name={`${uid}-intensity`}
              value={season.intensity}
              columns={3}
              onChange={(intensity) => set("intensity", intensity)}
              options={INTENSITY_OPTIONS}
            />
            <ColorInput
              label="Colour"
              value={season.tint}
              onChange={(tint) => set("tint", tint)}
              hint={
                ink === season.tint
                  ? "Reads on the store's ground as it is."
                  : `Too faint on the store's ground, so the store draws the nearest shade that reads at 3:1, ${ink}.`
              }
            />
            {isOpen ? (
              <EffectPreview
                kind={season.effect}
                intensity={season.intensity}
                ink={ink}
                ground={ground}
                text={appearance.colors.ink}
                label={`${EFFECT_LABELS[season.effect]} for ${info.name}, as the store draws it`}
              />
            ) : null}
          </EditorSection>

          <EditorSection index={4} id={`${uid}-ribbon`} title="Ribbon" description="A line in the announcement bar, in place of the store's promises while the season shows.">
            <Switch label="Show a ribbon" checked={season.ribbon.enabled} onChange={(event) => setRibbon({ enabled: event.target.checked })} />
            {season.ribbon.enabled ? (
              <div className="flex flex-col gap-4">
                <Field
                  label="Text"
                  hint={`${season.ribbon.text.length} of ${SEASON_LIMITS.ribbonText} characters. A phone fits about 32 to a line, the link included.`}
                  error={error("ribbon.text")}
                >
                  <Input value={season.ribbon.text} maxLength={SEASON_LIMITS.ribbonText} onChange={(event) => setRibbon({ text: event.target.value })} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                  <Field label="Link words" isOptional error={error("ribbon.linkLabel")}>
                    <Input value={season.ribbon.linkLabel} maxLength={SEASON_LIMITS.linkLabel} onChange={(event) => setRibbon({ linkLabel: event.target.value })} />
                  </Field>
                  <Field label="Link to" isOptional hint="A page of the store, such as /shop, or an https address." error={error("ribbon.href")}>
                    <Input
                      value={season.ribbon.href}
                      maxLength={SEASON_LIMITS.href}
                      inputMode="url"
                      spellCheck={false}
                      className="font-mono"
                      onChange={(event) => setRibbon({ href: event.target.value })}
                    />
                  </Field>
                </div>
              </div>
            ) : null}
          </EditorSection>

          <EditorSection index={5} id={`${uid}-accent`} title="Accent" description="For a few weeks the store's accent can take the season's colour. It is rebuilt to keep every pair at AA.">
            <Switch
              label="Take the season's accent while it shows"
              checked={season.accent.enabled}
              onChange={(event) => set("accent", { ...season.accent, enabled: event.target.checked })}
            />
            {season.accent.enabled ? (
              <div className="flex flex-col gap-4">
                <ColorInput label="Accent" value={season.accent.color} onChange={(color) => set("accent", { ...season.accent, color })} />
                {accent ? (
                  <div
                    className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xs border border-line p-4"
                    style={{ backgroundColor: ground, color: appearance.colors.ink }}
                  >
                    <span
                      className="inline-flex min-h-10 items-center rounded-button px-5 text-small font-medium"
                      style={{ backgroundColor: accent.colors.blueprint, color: accent.colors.onBlueprint }}
                    >
                      Add to cart
                    </span>
                    <span className="text-small underline underline-offset-[0.32em]" style={{ color: accent.colors.blueprintStrong }}>
                      A link in the text
                    </span>
                    <span aria-hidden="true" className="flex gap-1">
                      {Object.values(accent.colors).map((color, swatch) => (
                        <span key={swatch} className="size-4 rounded-xs border border-current/20" style={{ backgroundColor: color }} />
                      ))}
                    </span>
                  </div>
                ) : (
                  <p className="text-small text-warning">
                    With the store&apos;s colours this accent cannot keep every pair at AA, so the store keeps its own accent. Try a deeper or brighter shade.
                  </p>
                )}
              </div>
            ) : null}
          </EditorSection>
        </fieldset>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-5 lg:col-span-2">
          <Button
            variant="secondary"
            size="sm"
            isMagnetic={false}
            iconStart={<Eye {...ICON_PROPS} className="size-4" />}
            onClick={onPreview}
          >
            Preview on store
          </Button>
          <p className="max-w-[60ch] text-caption text-fg-muted">
            Shows {info.name} on the store in this tab, as set here, whatever the date. Nothing is saved and nobody else sees it.
          </p>
        </div>
      </div>
    </details>
  );
}
