"use client";

import { useId, useState } from "react";

import { DimensionLine } from "@/components/ui/dimension-line";
import { Swatch } from "@/components/ui/swatch";
import type { ModelDescriptor } from "@/lib/three/model-descriptor";

import { HeroFigure } from "./hero-figure";

export interface HeroColorway {
  key: string;
  name: string;
  hex: string;
  src: string;
  alt: string;
}

interface HeroProductProps {
  colorways: HeroColorway[];
  initialKey: string;
  dimensions: string;
  /** The product's 3D descriptor; with one, capable devices get the live view over the stills. */
  model: ModelDescriptor | null;
}

/**
 * The flagship on the hero: its picture (stills, then a live 3D view where the device allows),
 * the measured size under it and the swatches that choose the colourway.
 */
export function HeroProduct({ colorways, initialKey, dimensions, model }: HeroProductProps) {
  const [activeKey, setActiveKey] = useState(initialKey);
  const groupId = useId();
  const active = colorways.find((colorway) => colorway.key === activeKey) ?? colorways[0];

  return (
    <div className="flex flex-col gap-5">
      <HeroFigure colorways={colorways} activeKey={active?.key ?? initialKey} initialKey={initialKey} model={model} dimensions={dimensions} />

      <DimensionLine label={dimensions} description="Height, width and depth" tone="muted" reveal="load" delay={600} className="w-full" />

      <div role="radiogroup" aria-labelledby={`${groupId}-label`} className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <p id={`${groupId}-label`} className="type-label text-fg-muted">
          Colourway <span className="text-fg">{active?.name}</span>
        </p>
        <div className="flex items-center gap-1">
          {colorways.map((colorway) => {
            const isActive = colorway.key === active?.key;
            return (
              <button
                key={colorway.key}
                type="button"
                role="radio"
                aria-checked={isActive}
                aria-label={colorway.name}
                onClick={() => setActiveKey(colorway.key)}
                className="inline-flex size-11 items-center justify-center rounded-full"
              >
                <Swatch hex={colorway.hex} isSelected={isActive} size="md" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
