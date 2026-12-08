import { Annotation } from "@/components/ui/annotation";
import { DimensionLine } from "@/components/ui/dimension-line";
import { cn } from "@/lib/utils";

/** Milliseconds after load when each layer of the plate starts plotting. */
const PLOT_DELAY_MS = { cup: 250, cushion: 450, driver: 650, details: 900, hatch: 1500 };
const DIMENSION_DELAY_MS = 1300;
const ANNOTATION_DELAY_MS = 1700;
const ANNOTATION_STAGGER_MS = 220;

/** Plotting shapes: pathLength 1 lets one dash cover the whole outline (see `--animate-plot`). */
function plot(delayMs: number) {
  return { pathLength: 1, className: "animate-plot", style: { animationDelay: `${delayMs}ms` } } as const;
}

const SCREW_ANGLES_DEG = [45, 135, 225, 315];
const SCREW_RADIUS = 99;
const CENTRE = 200;

function screwPosition(angleDeg: number) {
  const radians = (angleDeg * Math.PI) / 180;
  return { cx: CENTRE + SCREW_RADIUS * Math.cos(radians), cy: CENTRE - SCREW_RADIUS * Math.sin(radians) };
}

/**
 * Front elevation of an ear cup in a 640 x 480 frame (drawing centred at 200, 200 of a -120..520
 * by -40..440 viewBox). Hairlines in ink, centre lines in blueprint, the cushion section hatched.
 */
function DriverDrawing({ className }: { className?: string }) {
  return (
    <svg viewBox="-120 -40 640 480" className={cn("fill-none stroke-current text-fg", className)} aria-hidden="true">
      <defs>
        <pattern
          id="driver-plate-hatch"
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
          className="text-fg-muted"
        >
          <line x1="0" y1="0" x2="0" y2="7" stroke="currentColor" strokeWidth="0.75" />
        </pattern>
      </defs>
      <g className="animate-fade stroke-accent-line" style={{ animationDelay: "120ms" }} strokeWidth="0.9" strokeDasharray="18 5 3 5">
        <path d="M 15 200 H 385" />
        <path d="M 200 15 V 385" />
      </g>
      <g strokeWidth="1.25">
        <circle cx={CENTRE} cy={CENTRE} r="170" {...plot(PLOT_DELAY_MS.cup)} />
        <circle cx={CENTRE} cy={CENTRE} r="161" strokeOpacity="0.45" {...plot(PLOT_DELAY_MS.cup + 120)} />
        <circle cx={CENTRE} cy={CENTRE} r="150" {...plot(PLOT_DELAY_MS.cushion)} />
        <circle cx={CENTRE} cy={CENTRE} r="112" {...plot(PLOT_DELAY_MS.cushion + 120)} />
        <circle cx={CENTRE} cy={CENTRE} r="86" strokeOpacity="0.45" {...plot(PLOT_DELAY_MS.driver)} />
        <circle cx={CENTRE} cy={CENTRE} r="74" {...plot(PLOT_DELAY_MS.driver + 80)} />
        <circle cx={CENTRE} cy={CENTRE} r="26" {...plot(PLOT_DELAY_MS.details)} />
        <circle cx={CENTRE} cy={CENTRE} r="9" strokeOpacity="0.6" {...plot(PLOT_DELAY_MS.details + 120)} />
      </g>
      <path
        d="M 50 200 a 150 150 0 1 0 300 0 a 150 150 0 1 0 -300 0 Z M 88 200 a 112 112 0 1 0 224 0 a 112 112 0 1 0 -224 0 Z"
        fillRule="evenodd"
        fill="url(#driver-plate-hatch)"
        stroke="none"
        className="animate-fade"
        style={{ animationDelay: `${PLOT_DELAY_MS.hatch}ms` }}
      />
      <g strokeWidth="1" className="animate-fade" style={{ animationDelay: `${PLOT_DELAY_MS.details}ms` }}>
        {SCREW_ANGLES_DEG.map((angle) => {
          const { cx, cy } = screwPosition(angle);
          return (
            <g key={angle}>
              <circle cx={cx} cy={cy} r="4.5" />
              <path d={`M ${cx - 2.5} ${cy} H ${cx + 2.5} M ${cx} ${cy - 2.5} V ${cy + 2.5}`} strokeWidth="0.75" />
            </g>
          );
        })}
      </g>
      <g strokeWidth="0.75" strokeDasharray="3 3" className="animate-fade stroke-fg-muted" style={{ animationDelay: `${DIMENSION_DELAY_MS}ms` }}>
        <path d="M 210 126 H 402" />
        <path d="M 210 274 H 402" />
        <path d="M 30 210 V 412" />
        <path d="M 370 210 V 412" />
      </g>
    </svg>
  );
}

const ANNOTATIONS = [
  // Leaders in container units (cqw) scale with the plate, so each label clears the outline at every width.
  { label: "Driver", detail: "Beryllium dome", x: 43.4, y: 41.2, side: "left", leaderClassName: "w-[19cqw]" },
  { label: "Cushion", detail: "Memory foam", x: 30.8, y: 59.3, side: "left", leaderClassName: "w-[7cqw]" },
  { label: "Cup", detail: "Aluminium", x: 68.8, y: 25, side: "right", leaderClassName: "w-[10cqw]" },
] as const;

/** Hero plate: the ear-cup drawing with its two dimensions and three callouts, all drawn on load. */
export function DriverPlate({ className }: { className?: string }) {
  return (
    <figure className={className}>
      <figcaption className="flex items-baseline justify-between gap-4 border-b border-line pb-3 type-label text-fg-muted">
        <span>Fig. 01 — Ear cup, front elevation</span>
        <span className="type-figure">2:1</span>
      </figcaption>
      <div className="@container relative mt-2 aspect-[4/3]">
        <DriverDrawing className="absolute inset-0 size-full" />
        <DimensionLine
          label="Ø 96 mm"
          description="Cup diameter"
          reveal="load"
          delay={DIMENSION_DELAY_MS}
          className="absolute top-[92.7%] left-[23.44%] w-[53.13%] -translate-y-1/2"
        />
        <DimensionLine
          label="Ø 40 mm"
          description="Driver diameter"
          orientation="vertical"
          tone="accent"
          reveal="load"
          delay={DIMENSION_DELAY_MS + ANNOTATION_STAGGER_MS}
          className="absolute top-[34.58%] left-[80.47%] h-[30.83%] -translate-x-1/2"
        />
        {ANNOTATIONS.map((annotation, index) => (
          <Annotation
            key={annotation.label}
            {...annotation}
            reveal="load"
            delay={ANNOTATION_DELAY_MS + index * ANNOTATION_STAGGER_MS}
            className="invisible md:visible"
          />
        ))}
      </div>
    </figure>
  );
}
