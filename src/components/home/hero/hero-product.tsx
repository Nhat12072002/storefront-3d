"use client";

import Image from "next/image";
import { useId, useState } from "react";

import { Annotation } from "@/components/ui/annotation";
import { DimensionLine } from "@/components/ui/dimension-line";
import { Swatch } from "@/components/ui/swatch";
import { cn } from "@/lib/utils";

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
}

/** Callouts placed on the hero view of the Sotto One (percent of the square picture). */
const CALLOUTS = [
  { label: "Anodised aluminium", detail: "Cups and yokes", x: 27.5, y: 50, side: "left" },
  { label: "Stainless steel core", detail: "Headband", x: 70, y: 21, side: "right" },
  { label: "Volume dial", detail: "Right cup", x: 81.5, y: 69, side: "right" },
  { label: "Memory-foam cushions", detail: "Magnetic, replaceable", x: 18.5, y: 71, side: "left" },
] as const;

const FIRST_CALLOUT_DELAY_MS = 900;
const CALLOUT_STEP_MS = 220;

/**
 * The flagship on the hero: the cut-out of each colourway is stacked and cross-faded, so switching is
 * instant; blueprint callouts draw in on load; the measured size runs under the picture; the swatches
 * choose the colourway.
 */
export function HeroProduct({ colorways, initialKey, dimensions }: HeroProductProps) {
  const [activeKey, setActiveKey] = useState(initialKey);
  const groupId = useId();
  const active = colorways.find((colorway) => colorway.key === activeKey) ?? colorways[0];

  return (
    <div className="flex flex-col gap-5">
      <div className="@container relative aspect-square w-full">
        {colorways.map((colorway) => {
          const isActive = colorway.key === active?.key;
          return (
            <Image
              key={colorway.key}
              src={colorway.src}
              alt={isActive ? colorway.alt : ""}
              aria-hidden={isActive ? undefined : true}
              fill
              sizes="(min-width: 1024px) 56vw, 100vw"
              quality={90}
              preload={colorway.key === initialKey}
              className={cn(
                "object-contain transition-[opacity,scale] duration-slow ease-out",
                isActive ? "scale-100 opacity-100" : "scale-[0.985] opacity-0",
              )}
            />
          );
        })}
        <div className="absolute inset-0 hidden md:block">
          {CALLOUTS.map((callout, index) => (
            <Annotation
              key={callout.label}
              label={callout.label}
              detail={callout.detail}
              x={callout.x}
              y={callout.y}
              side={callout.side}
              reveal="load"
              delay={FIRST_CALLOUT_DELAY_MS + index * CALLOUT_STEP_MS}
              leaderClassName="w-[7cqw]"
            />
          ))}
        </div>
      </div>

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
