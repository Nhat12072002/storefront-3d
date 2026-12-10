"use client";

import { Star } from "lucide-react";
import { useId } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { Radio } from "@/components/ui/radio";
import { Switch } from "@/components/ui/switch";
import { MAX_RATING } from "@/domain/catalog/rating";
import { cn } from "@/lib/utils";

import type { FilterSelection } from "./listing-url";

/** Minimum ratings offered, best first. One star and up would filter nothing out. */
const RATING_STEPS = [4, 3, 2] as const;
const ANY_RATING = "any";

/** A row of stars drawn in ink: the filled ones for the rating, hairline outlines for the rest. */
export function StarRow({ value, className }: { value: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex gap-0.5", className)}>
      {Array.from({ length: MAX_RATING }, (_, index) => (
        <Star
          key={index}
          {...ICON_PROPS}
          className={cn("size-3.5", index < value ? "fill-current text-fg" : "text-fg-muted/60")}
        />
      ))}
    </span>
  );
}

export interface RatingOptionsProps {
  value: number | undefined;
  onChange: (next: number | undefined) => void;
}

/** "4 stars and up" radios, plus "Any rating" to lift the filter. */
export function RatingOptions({ value, onChange }: RatingOptionsProps) {
  const name = useId();
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className="sr-only">Rating</legend>
      {RATING_STEPS.map((step) => (
        <Radio
          key={step}
          name={name}
          value={String(step)}
          checked={value === step}
          onChange={() => onChange(step)}
          label={
            <span className="inline-flex items-center gap-2.5">
              <StarRow value={step} />
              <span>{step} stars and up</span>
            </span>
          }
        />
      ))}
      <Radio
        name={name}
        value={ANY_RATING}
        checked={value === undefined}
        onChange={() => onChange(undefined)}
        label="Any rating"
      />
    </fieldset>
  );
}

export interface AvailabilityOptionsProps {
  selection: FilterSelection;
  onChange: (next: FilterSelection) => void;
}

/** The two yes/no filters. Off means "show everything", so an unchecked switch clears the key. */
export function AvailabilityOptions({ selection, onChange }: AvailabilityOptionsProps) {
  return (
    <div className="flex flex-col">
      <Switch
        label="In stock only"
        checked={selection.inStock === true}
        onChange={(event) => onChange({ ...selection, inStock: event.currentTarget.checked || undefined })}
      />
      <Switch
        label="On sale only"
        checked={selection.onSale === true}
        onChange={(event) => onChange({ ...selection, onSale: event.currentTarget.checked || undefined })}
      />
    </div>
  );
}
