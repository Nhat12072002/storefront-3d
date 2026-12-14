import type { Ref } from "react";

import { cn } from "@/lib/utils";

/**
 * The instrument under the live drawing: how far the product is taken apart, read out in percent
 * on a hairline scale, as One turn reads its angle. It only reports (the scroll is the control),
 * so it is hidden from assistive technology. The live scene writes the readout, the fill and the
 * thumb in the frame it draws (three/anatomy/anatomy-overlay.ts). Where the plate rests on the
 * exploded still, it reads fully apart: from the first paint under motion-still (CSS), and once
 * the stage turns static.
 */

const TICK_STEP = 5;
const LONG_TICK_STEP = 25;
const FULL = 100;

function tickPath(): string {
  const segments: string[] = [];
  for (let value = 0; value <= FULL; value += TICK_STEP) {
    const length = value % LONG_TICK_STEP === 0 ? 12 : 5;
    segments.push(`M ${value} ${12 - length} V 12`);
  }
  return segments.join(" ");
}

const TICKS = tickPath();
const EMPTY_FILL = { transform: "scaleX(0)" } as const;

interface ExplodeScaleProps {
  readoutRef: Ref<HTMLSpanElement>;
  fillRef: Ref<HTMLDivElement>;
  thumbRef: Ref<HTMLDivElement>;
  /** The plate's still at rest is the exploded one: the scale then rests fully apart. */
  restsApart: boolean;
  /** The stage is static (decided after the first paint, as motion-still is before it). */
  isStatic: boolean;
  className?: string;
}

export function ExplodeScale({ readoutRef, fillRef, thumbRef, restsApart, isStatic, className }: ExplodeScaleProps) {
  const isApart = restsApart && isStatic;
  return (
    <div aria-hidden="true" className={cn("flex items-start gap-5 md:gap-8", className)}>
      <p className="flex shrink-0 items-baseline gap-2.5 type-label text-fg-muted">
        <span>Apart</span>
        <span className="type-figure text-title leading-none text-fg">
          <span ref={readoutRef} className={cn(restsApart && "motion-still:hidden", isApart && "hidden")}>
            000
          </span>
          <span className={cn("hidden", restsApart && "motion-still:inline", isApart && "inline")}>100</span>%
        </span>
      </p>
      <div className="relative mt-1 h-10 min-w-0 flex-1">
        <svg viewBox={`0 0 ${FULL} 12`} preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-3 w-full overflow-visible">
          <path d={TICKS} vectorEffect="non-scaling-stroke" className="stroke-line-strong" fill="none" />
        </svg>
        <div className="absolute inset-x-0 top-3 h-px bg-line-strong" />
        <div
          ref={fillRef}
          className={cn(
            "absolute inset-x-0 top-[11px] h-0.5 origin-left bg-fg",
            restsApart && "motion-still:[transform:none]!",
            isApart && "[transform:none]!",
          )}
          style={EMPTY_FILL}
        />
        <div
          ref={thumbRef}
          className={cn("absolute top-0 left-0 h-full w-0", restsApart && "motion-still:left-full!", isApart && "left-full!")}
        >
          <span className="absolute top-[-5px] left-0 h-[21px] w-0.5 -translate-x-1/2 bg-fg" />
          <span className="absolute top-[-9px] left-0 size-2 -translate-x-1/2 rotate-45 bg-fg" />
        </div>
        <span className="absolute top-6 left-0 type-label whitespace-nowrap text-fg-muted">Assembled</span>
        <span className="absolute top-6 right-0 type-label whitespace-nowrap text-fg-muted">Taken apart</span>
      </div>
    </div>
  );
}
