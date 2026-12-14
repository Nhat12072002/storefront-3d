import type { Ref } from "react";

import { cn } from "@/lib/utils";

/**
 * The protractor behind the stage: a ring the size of the stage's square, a tick every 5° (long
 * every 45°), the cardinal angles printed inside, a diamond at each stop, an index that travels
 * with the camera and an arc drawn from 000 to the current angle. θ runs clockwise from twelve
 * o'clock, the way a dial reads. The canvas is transparent, so the dial shows round the product
 * and the product hides it where it stands in front.
 *
 * Decorative (the ruler is the control and carries the value). The page's scroll driver writes
 * the arc and the index straight into the SVG every frame the angle changes (TurnInstruments).
 */

/** Drawn in a 1000-unit box at 112% of the stage: the ring meets the stage's edges. */
const VIEW = 1000;
const CENTER = VIEW / 2;
const RING = 446;
const MINOR_TICK = 12;
const MAJOR_TICK = 28;
/** The index: a small wedge outside the ticks, pointing at the ring. */
const INDEX_INNER = RING + MAJOR_TICK + 6;
const INDEX_DEPTH = 16;
const INDEX_HALF_WIDTH = 8;
/**
 * Cardinal labels sit a fixed distance inside the ring (in CSS, so it holds on a phone's small
 * dial as on a wide one), clear of the ticks and of the product's widest reach.
 */
const LABEL_RING = `${(RING / VIEW) * 100}%`;
const LABEL_INSET = "1.5rem";
const DIAMOND = 9;
const CARDINALS = [0, 90, 180, 270] as const;
const DEG = Math.PI / 180;

function polar(radius: number, theta: number): [number, number] {
  return [CENTER + Math.sin(theta * DEG) * radius, CENTER - Math.cos(theta * DEG) * radius];
}

function tickPath(filter: (theta: number) => boolean, length: number): string {
  const segments: string[] = [];
  for (let theta = 0; theta < 360; theta += 5) {
    if (!filter(theta)) continue;
    const [x1, y1] = polar(RING, theta);
    const [x2, y2] = polar(RING + length, theta);
    segments.push(`M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`);
  }
  return segments.join("");
}

const MINOR_TICKS = tickPath((theta) => theta % 45 !== 0, MINOR_TICK);
const MAJOR_TICKS = tickPath((theta) => theta % 45 === 0, MAJOR_TICK);
const INDEX_PATH = `M${CENTER} ${CENTER - INDEX_INNER}l${-INDEX_HALF_WIDTH} ${-INDEX_DEPTH}h${INDEX_HALF_WIDTH * 2}z`;
/** Centre lines of a drawing (long dash, short dash), as the product page's detail lens draws them. */
const CENTRE_LINES = `M${CENTER} ${CENTER - RING + 40}V${CENTER + RING - 40}M${CENTER - RING + 40} ${CENTER}H${CENTER + RING - 40}`;

export interface TurnDialProps {
  /** Angles of the stops (0..360); 360 shares the diamond of 0. */
  stops: readonly number[];
  /** Stops up to this index are passed: their diamonds fill. */
  chapter: number;
  /** The ring has drawn itself in (once, when the frame comes into view). */
  isDrawn: boolean;
  arcRef: Ref<SVGCircleElement>;
  indexRef: Ref<SVGGElement>;
  className?: string;
}

export function TurnDial({ stops, chapter, isDrawn, arcRef, indexRef, className }: TurnDialProps) {
  return (
    <div
      aria-hidden="true"
      data-drawn={isDrawn ? "" : undefined}
      className={cn("group/dial pointer-events-none absolute -inset-[6%] select-none", className)}
    >
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="absolute inset-0 size-full overflow-visible" fill="none">
        <path
          d={CENTRE_LINES}
          strokeDasharray="22 7 4 7"
          vectorEffect="non-scaling-stroke"
          className="stroke-line opacity-0 transition-opacity delay-700 duration-reveal ease-out group-data-drawn/dial:opacity-100"
        />
        {/* The ring plots itself once, as the store's line drawings do. */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING}
          pathLength={1}
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
          vectorEffect="non-scaling-stroke"
          className="stroke-line-strong [stroke-dasharray:1_1] [stroke-dashoffset:1] transition-[stroke-dashoffset] duration-draw ease-draw group-data-drawn/dial:[stroke-dashoffset:0]"
        />
        <g className="opacity-0 transition-opacity delay-300 duration-reveal ease-out group-data-drawn/dial:opacity-100">
          <path d={MINOR_TICKS} vectorEffect="non-scaling-stroke" className="stroke-line-strong" />
          <path d={MAJOR_TICKS} vectorEffect="non-scaling-stroke" className="stroke-fg-muted" />
        </g>
        <circle
          ref={arcRef}
          cx={CENTER}
          cy={CENTER}
          r={RING}
          pathLength={360}
          strokeDasharray="360 360"
          strokeDashoffset={360}
          strokeWidth={2}
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
          vectorEffect="non-scaling-stroke"
          className="stroke-fg"
        />
        {stops.map((theta, index) => {
          if (theta >= 360 && stops.some((other) => other === 0)) return null;
          const [x, y] = polar(RING, theta);
          const isPassed = index <= chapter;
          return (
            <rect
              key={theta}
              x={x - DIAMOND / 2}
              y={y - DIAMOND / 2}
              width={DIAMOND}
              height={DIAMOND}
              transform={`rotate(45 ${x} ${y})`}
              vectorEffect="non-scaling-stroke"
              className={cn(
                "stroke-fg transition-[fill] duration-base ease-out",
                isPassed ? "fill-fg" : "fill-ground",
              )}
            />
          );
        })}
        <g ref={indexRef} className="text-fg">
          <path d={INDEX_PATH} className="fill-current" />
        </g>
      </svg>
      {CARDINALS.map((theta) => {
        const sin = Math.round(Math.sin(theta * DEG));
        const cos = Math.round(Math.cos(theta * DEG));
        const reach = `(${LABEL_RING} - ${LABEL_INSET})`;
        return (
          <span
            key={theta}
            className={cn(
              "absolute -translate-x-1/2 -translate-y-1/2 type-label text-fg-muted opacity-0 transition-opacity delay-500 duration-reveal ease-out group-data-drawn/dial:opacity-100",
              // On a phone's dial the product's width reaches past the side labels: only 000 and 180 stay.
              sin !== 0 && "max-md:hidden",
            )}
            style={{ left: `calc(50% + ${sin} * ${reach})`, top: `calc(50% - ${cos} * ${reach})` }}
          >
            {String(theta).padStart(3, "0")}
          </span>
        );
      })}
    </div>
  );
}
