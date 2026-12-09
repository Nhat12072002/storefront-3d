"use client";

import type { PointerEvent } from "react";

import { Swatch } from "@/components/ui/swatch";
import { STORE } from "@/config/store";
import { cn } from "@/lib/utils";
import type { ProductColorOption } from "@/types/catalog";

/** Dots shown before the rest collapse into "+2". */
const MAX_VISIBLE_SWATCHES = 5;

const listFormat = new Intl.ListFormat(STORE.locale, { style: "long", type: "conjunction" });

export interface ProductCardSwatchesProps {
  colors: ProductColorOption[];
  /** Hovering a dot with a mouse previews that colour on the card's picture; leaving clears it. */
  onPreview: (colorKey: string | null) => void;
  /** Clicking the dots opens the product, like the rest of the card. */
  onSelect: () => void;
  className?: string;
}

function isMouse(event: PointerEvent): boolean {
  return event.pointerType === "mouse" || event.pointerType === "pen";
}

/**
 * The colourways of a card as a row of dots. Visual only for assistive technology, which hears one
 * sentence instead ("4 colours: Graphite, Stone, Blueprint and Sand"). Sold-out colours are faded.
 */
export function ProductCardSwatches({ colors, onPreview, onSelect, className }: ProductCardSwatchesProps) {
  const visible = colors.slice(0, MAX_VISIBLE_SWATCHES);
  const hiddenCount = colors.length - visible.length;
  const spoken = `${colors.length} colours: ${listFormat.format(colors.map((color) => color.colorName))}`;

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <p className="sr-only">{spoken}</p>
      {/* Raised above the card's stretched link so the dots can be hovered; a click still opens the product. */}
      <ul
        aria-hidden="true"
        className="relative z-raised -ml-1 flex cursor-pointer items-center"
        onPointerLeave={() => onPreview(null)}
        onClick={onSelect}
      >
        {visible.map((color) => (
          <li
            key={color.colorKey}
            className="p-1"
            onPointerEnter={(event) => {
              if (isMouse(event) && color.imageUrl) onPreview(color.colorKey);
            }}
          >
            <Swatch hex={color.colorHex} size="sm" className={cn(!color.isAvailable && "opacity-40")} />
          </li>
        ))}
      </ul>
      {hiddenCount > 0 ? (
        <span aria-hidden="true" className="type-figure text-label text-fg-muted">
          +{hiddenCount}
        </span>
      ) : null}
    </div>
  );
}
