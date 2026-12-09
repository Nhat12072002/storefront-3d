"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Swatch } from "@/components/ui/swatch";
import { cn } from "@/lib/utils";
import type { FacetOption } from "@/types/catalog";

import { toggleValue } from "./listing-url";

const COUNT_DIGITS = 2;

/** Counts as two-digit figures ("08"), the numbering style of the whole site. */
export function formatCount(count: number): string {
  return String(count).padStart(COUNT_DIGITS, "0");
}

export interface FacetListProps {
  /** Group name for the accessible label of the list ("Brand"). */
  legend: string;
  options: readonly FacetOption[];
  selected: readonly string[] | undefined;
  onChange: (next: string[] | undefined) => void;
}

/** An option nobody can pick right now stays listed (so the list does not jump) but is disabled. */
function isUnavailable(option: FacetOption, isChecked: boolean): boolean {
  return option.count === 0 && !isChecked;
}

/** Brands (and any plain list facet): checkboxes with the product count beside each name. */
export function FacetCheckboxList({ legend, options, selected, onChange }: FacetListProps) {
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => {
        const isChecked = selected?.includes(option.value) ?? false;
        return (
          <Checkbox
            key={option.value}
            checked={isChecked}
            disabled={isUnavailable(option, isChecked)}
            onChange={() => onChange(toggleValue(selected, option.value))}
            label={
              <span className="inline-flex items-baseline gap-2">
                <span>{option.label}</span>
                <span className="type-figure text-caption text-fg-muted">{formatCount(option.count)}</span>
              </span>
            }
          />
        );
      })}
    </fieldset>
  );
}

/** Colours as swatches with their names: the swatch carries the selection ring. */
export function ColourSwatchList({ legend, options, selected, onChange }: FacetListProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="grid grid-cols-2 gap-x-4">
        {options.map((option) => {
          const isChecked = selected?.includes(option.value) ?? false;
          return (
            <label
              key={option.value}
              className="group/swatch flex min-h-11 items-center gap-2.5 rounded-xs has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={isChecked}
                disabled={isUnavailable(option, isChecked)}
                onChange={() => onChange(toggleValue(selected, option.value))}
              />
              <Swatch
                hex={option.hex ?? "transparent"}
                isSelected={isChecked}
                className={cn(!isChecked && "group-hover/swatch:border-line-strong")}
              />
              <span className="min-w-0 flex-1 truncate text-small text-fg">{option.label}</span>
              <span className="type-figure text-caption text-fg-muted">{formatCount(option.count)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Sizes as mono chips ("5.25 IN"), the way a spec sheet prints them. */
export function SizeChipList({ legend, options, selected, onChange }: FacetListProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const isChecked = selected?.includes(option.value) ?? false;
          return (
            <label
              key={option.value}
              className="type-label inline-flex min-h-11 items-center gap-2 rounded-xs border border-line-strong px-3.5 text-fg transition-[border-color,background-color,color] duration-base ease-standard hover:border-fg has-checked:border-accent-line has-checked:bg-accent-line/8 has-checked:text-accent has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={isChecked}
                disabled={isUnavailable(option, isChecked)}
                onChange={() => onChange(toggleValue(selected, option.value))}
              />
              <span>{option.label}</span>
              <span className="type-figure text-fg-muted">{formatCount(option.count)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
