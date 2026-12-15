import type { PointerEvent } from "react";

import { ANATOMY_STORY, type PartLeader } from "@/components/three/anatomy/anatomy-channel";
import type { PartEntry } from "@/lib/three/product-parts";
import { cn, padFigure } from "@/lib/utils";

/**
 * The numbered parts list of an Anatomy drawing and the dot that carries the same number on the
 * plate. The list holds the content (the dots are decorative); on a fine pointer, hovering an
 * entry lights its dot. Entries are not controls: they hold no action, so they take no focus.
 */

interface PartDotProps {
  number: number;
  /** Lit: the list entry of the same part is hovered. */
  isActive?: boolean;
  className?: string;
}

/** A part's number in a 22 px circle on the accent hairline, as drawn on a parts drawing. */
export function PartDot({ number, isActive = false, className }: PartDotProps) {
  return (
    <span
      className={cn(
        "grid size-[22px] shrink-0 place-items-center rounded-full border border-accent-line bg-ground type-figure text-[0.6875rem] leading-none text-fg",
        "outline-1 outline-offset-2 outline-transparent transition-[scale,outline-color,background-color,color] duration-base ease-out",
        isActive && "scale-125 bg-accent-fill text-on-accent outline-accent-line",
        className,
      )}
    >
      {number}
    </span>
  );
}

interface PartCalloutProps {
  number: number;
  leader: PartLeader;
  isActive: boolean;
  /**
   * "live": drawn in when its layer (a `group/dots` ancestor) is marked `data-shown`, `order`
   * places it in the sequence; "still": always drawn.
   */
  mode: "live" | "still";
  order?: number;
}

/**
 * A part's callout on the plate, as a parts drawing draws it: a point on the part, a hairline
 * leader and the numbered balloon at its end, above or below the part. Positioned by its parent at
 * the point; the balloon carries `data-balloon` for tests and probes.
 */
export function PartCallout({ number, leader, isActive, mode, order = 0 }: PartCalloutProps) {
  const isUp = leader.direction === "up";
  const isLive = mode === "live";
  const length = `calc(var(--leader) * ${leader.reach})`;
  const delay = (step: number) => (isLive ? `${order * ANATOMY_STORY.dotStaggerMs + step}ms` : undefined);
  return (
    <>
      <span
        className={cn(
          "absolute top-0 left-0 size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-line",
          isLive && "scale-0 transition-[scale] duration-fast ease-out group-data-[shown]/dots:scale-100",
        )}
        style={{ transitionDelay: delay(0) }}
      />
      <span
        className={cn(
          "absolute left-0 w-px -translate-x-1/2 bg-accent-line",
          isUp ? "bottom-0 origin-bottom" : "top-0 origin-top",
          isLive && "scale-y-0 transition-[scale] duration-base ease-out group-data-[shown]/dots:scale-y-100",
        )}
        style={{ height: length, transitionDelay: delay(60) }}
      />
      <span
        data-balloon=""
        className={cn(
          "absolute left-0 -translate-x-1/2",
          isLive && "scale-50 opacity-0 transition-[opacity,scale] duration-base ease-out group-data-[shown]/dots:scale-100 group-data-[shown]/dots:opacity-100",
        )}
        style={{ [isUp ? "bottom" : "top"]: length, transitionDelay: delay(180) }}
      >
        <PartDot number={number} isActive={isActive} />
      </span>
    </>
  );
}

interface PartsListProps {
  parts: readonly PartEntry[];
  activePart: string | null;
  /** A fine pointer entered (part) or left (null) an entry. */
  onHover: (part: string | null) => void;
  className?: string;
}

/** Only a mouse or a pen hovers: a tap on a touch screen must not leave a dot lit. */
function isFinePointer(event: PointerEvent): boolean {
  return event.pointerType === "mouse" || event.pointerType === "pen";
}

export function PartsList({ parts, activePart, onHover, className }: PartsListProps) {
  return (
    <div className={className}>
      <p className="flex items-baseline justify-between gap-4 border-b border-line pb-3 type-label text-fg-muted">
        <span>Parts</span>
        <span className="type-figure">{padFigure(parts.length)}</span>
      </p>
      <ol>
        {parts.map((entry, index) => {
          const isActive = entry.part === activePart;
          return (
            <li
              key={entry.part}
              data-part={entry.part}
              onPointerEnter={(event) => isFinePointer(event) && onHover(entry.part)}
              onPointerLeave={(event) => isFinePointer(event) && onHover(null)}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 border-b border-line py-3 md:py-3.5"
            >
              <PartDot number={index + 1} isActive={isActive} className="self-start" />
              <div className="min-w-0">
                <p className={cn("text-body text-fg transition-colors duration-base ease-out", isActive && "text-accent")}>{entry.name}</p>
                {entry.note ? <p className="mt-0.5 text-small text-fg-muted">{entry.note}</p> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
