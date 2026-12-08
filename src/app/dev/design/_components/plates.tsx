import { cn } from "@/lib/utils";

/**
 * Line drawings that stand in for pictures on this sheet (the rendered product images are not in
 * the repository yet). They draw in `currentColor`, so each reads on any ground.
 */
interface PlateProps {
  className?: string;
}

const SVG_CLASSES = "fill-none stroke-current";

/** Turntable, top view: plinth, platter, record grooves, tonearm. */
export function TurntablePlate({ className }: PlateProps) {
  return (
    <svg viewBox="0 0 400 320" className={cn(SVG_CLASSES, className)} aria-hidden="true">
      <rect x="40" y="30" width="320" height="260" rx="6" strokeWidth="1.25" />
      <circle cx="170" cy="160" r="108" strokeWidth="1.25" />
      <circle cx="170" cy="160" r="96" strokeOpacity="0.5" />
      <circle cx="170" cy="160" r="80" strokeOpacity="0.3" />
      <circle cx="170" cy="160" r="64" strokeOpacity="0.3" />
      <circle cx="170" cy="160" r="30" strokeWidth="1.25" />
      <circle cx="170" cy="160" r="3" />
      <circle cx="318" cy="70" r="16" strokeWidth="1.25" />
      <path d="M 318 70 L 312 196 L 236 236" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="226" y="230" width="18" height="12" rx="2" transform="rotate(-28 235 236)" strokeWidth="1.25" />
      <circle cx="330" cy="262" r="8" />
    </svg>
  );
}

/** Bookshelf speaker, front view: cabinet, tweeter, woofer with surround. */
export function SpeakerPlate({ className }: PlateProps) {
  return (
    <svg viewBox="0 0 400 320" className={cn(SVG_CLASSES, className)} aria-hidden="true">
      <rect x="120" y="20" width="160" height="280" rx="8" strokeWidth="1.25" />
      <circle cx="200" cy="82" r="22" strokeWidth="1.25" />
      <circle cx="200" cy="82" r="10" strokeOpacity="0.5" />
      <circle cx="200" cy="200" r="62" strokeWidth="1.25" />
      <circle cx="200" cy="200" r="52" strokeOpacity="0.5" />
      <circle cx="200" cy="200" r="18" strokeWidth="1.25" />
      <circle cx="200" cy="282" r="5" strokeOpacity="0.6" />
    </svg>
  );
}

/** In-ear buds in their case, top view. */
export function BudsPlate({ className }: PlateProps) {
  return (
    <svg viewBox="0 0 400 320" className={cn(SVG_CLASSES, className)} aria-hidden="true">
      <rect x="90" y="70" width="220" height="180" rx="72" strokeWidth="1.25" />
      <path d="M 90 150 H 310" strokeOpacity="0.5" />
      <circle cx="160" cy="190" r="30" strokeWidth="1.25" />
      <circle cx="160" cy="190" r="14" strokeOpacity="0.5" />
      <circle cx="240" cy="190" r="30" strokeWidth="1.25" />
      <circle cx="240" cy="190" r="14" strokeOpacity="0.5" />
      <circle cx="200" cy="108" r="4" />
    </svg>
  );
}
