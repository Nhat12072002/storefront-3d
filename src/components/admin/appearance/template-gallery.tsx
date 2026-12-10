"use client";

import Image from "next/image";

import { StatusBadge } from "@/components/admin/kit";
import { STORE } from "@/config/store";
import { APPEARANCE_TEMPLATES, type Appearance, type AppearanceTemplate, type TemplateId } from "@/domain/appearance";
import { cn } from "@/lib/utils";

import { ScopedAppearance } from "./scoped-appearance";

/** A product every template is drawn with, so the six read as the same store. */
const SAMPLE_PRODUCT = { src: "/images/products/nordhavn-b2/walnut-hero.webp", alt: "" } as const;

/**
 * A template as a miniature sheet: its grounds, rules, type, corners and accent, with a product
 * cut-out on its tile and the band along the foot. Sizes are fixed pixels (a thumbnail does not
 * follow the screen); everything else is the template's own tokens.
 */
export function TemplateThumb({ appearance, number }: { appearance: Appearance; number: string }) {
  return (
    <ScopedAppearance
      appearance={appearance}
      aria-hidden="true"
      className="@container relative flex aspect-[4/3] flex-col overflow-hidden rounded-xs border border-line"
    >
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5 font-mono text-[9px] tracking-[0.08em] text-fg-muted [text-transform:var(--label-case)]">
        <span className="text-fg">{STORE.name}</span>
        <span>Sheet {number}</span>
      </div>
      <div className="grid flex-1 grid-cols-[1.1fr_1fr] gap-2 px-3 pt-2.5">
        <div className="flex min-w-0 flex-col justify-between pb-2.5">
          <p
            className="text-[21px] leading-[1.02] tracking-[-0.02em] text-fg"
            style={{ fontFamily: "var(--font-display)", fontWeight: "var(--text-headline--font-weight)" }}
          >
            Measured sound.
          </p>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-5 items-center rounded-button bg-accent-fill px-2 text-[9px] font-medium whitespace-nowrap text-on-accent">
              Add to cart
            </span>
            <span className="hidden h-5 items-center rounded-button border border-fg px-2 text-[9px] font-medium whitespace-nowrap text-fg @[15rem]:inline-flex">
              Compare
            </span>
          </div>
        </div>
        <div className="relative mb-2.5 rounded-sm ground-surface">
          <Image src={SAMPLE_PRODUCT.src} alt={SAMPLE_PRODUCT.alt} fill sizes="7rem" className="object-contain p-1.5" />
          <span className="absolute top-1 left-1.5 font-mono text-[8px] text-fg-muted">01</span>
        </div>
      </div>
      <div className="flex items-center justify-between ground-ink px-3 py-1.5 font-mono text-[8px] tracking-[0.08em] [text-transform:var(--label-case)]">
        <span>Free shipping over $150</span>
        <span className="flex gap-1">
          <span className="size-2 rounded-full bg-accent-fill" />
          <span className="size-2 rounded-full bg-accent-line" />
          <span className="size-2 rounded-full border border-line-strong bg-fg-muted" />
        </span>
      </div>
    </ScopedAppearance>
  );
}

export interface TemplateGalleryProps {
  /** The template the working appearance is based on. */
  selected: Appearance["template"];
  /** The template the store shows now, unchanged since it was chosen. */
  liveTemplate: TemplateId | null;
  onSelect: (template: AppearanceTemplate) => void;
}

/**
 * The complete looks, one radio each. Choosing one replaces every token in the working copy (undo
 * brings the previous one back); nothing reaches the store until it is saved.
 */
export function TemplateGallery({ selected, liveTemplate, onSelect }: TemplateGalleryProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Template</legend>
      <ul className="grid gap-x-5 gap-y-7 sm:grid-cols-2 2xl:grid-cols-3">
        {APPEARANCE_TEMPLATES.map((template, index) => {
          const isSelected = template.id === selected;
          const number = String(index + 1).padStart(2, "0");
          return (
            <li key={template.id}>
              <label
                className={cn(
                  "group flex h-full cursor-pointer flex-col gap-3 rounded-sm p-2 outline-offset-2 transition-[background-color,box-shadow] duration-base ease-standard -m-2",
                  "hover:bg-fg/4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
                  isSelected && "bg-accent-line/6 shadow-[inset_0_0_0_1px_var(--color-accent-line)]",
                )}
              >
                <input
                  type="radio"
                  name="appearance-template"
                  value={template.id}
                  checked={isSelected}
                  onChange={() => onSelect(template)}
                  className="sr-only"
                />
                <TemplateThumb appearance={template.appearance} number={number} />
                <span className="flex flex-col gap-1 px-1">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="type-label type-figure text-fg-muted">{number}</span>
                    <span className="text-body font-medium text-fg">{template.name}</span>
                    {liveTemplate === template.id ? <StatusBadge tone="positive">On the store</StatusBadge> : null}
                  </span>
                  <span className="text-caption text-fg-muted">{template.description}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
