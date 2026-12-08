import { Star } from "lucide-react";

import { ICON_PROPS } from "@/components/ui/icon";
import { clamp, cn, cssVars } from "@/lib/utils";

const MAX_RATING = 5;
const STAR_SLOTS = Array.from({ length: MAX_RATING }, (_, slot) => slot);

export type RatingStarsSize = "sm" | "md";

/** Star edge and gap in pixels: the filled row is clipped in these units, so 4.5 fills exactly 4½ stars. */
const SIZES: Record<RatingStarsSize, { star: number; gap: number; figure: string }> = {
  sm: { star: 12, gap: 2, figure: "text-label" },
  md: { star: 16, gap: 3, figure: "text-caption" },
};

export interface RatingStarsProps {
  /** Average rating from 0 to 5; fractions are drawn as partly filled stars (4.55 reads "4.6"). */
  value: number;
  /** Number of reviews. Shown in brackets; 0 replaces the stars with "No reviews yet". */
  count?: number;
  size?: RatingStarsSize;
  className?: string;
}

function spokenRating(figure: string, count: number | undefined): string {
  if (count === undefined) return `Rated ${figure} out of ${MAX_RATING}`;
  return `Rated ${figure} out of ${MAX_RATING} from ${count} ${count === 1 ? "review" : "reviews"}`;
}

function StarRow({ isFilled, size }: { isFilled: boolean; size: number }) {
  return STAR_SLOTS.map((slot) => (
    <Star
      key={slot}
      {...ICON_PROPS}
      fill={isFilled ? "currentColor" : "none"}
      className="shrink-0"
      style={{ width: size, height: size }}
    />
  ));
}

/**
 * Five stars with a partly filled last star, then the average and the review count in mono
 * figures. Screen readers hear one sentence ("Rated 4.6 out of 5 from 11 reviews").
 */
export function RatingStars({ value, count, size = "sm", className }: RatingStarsProps) {
  if (count === 0) {
    return <span className={cn("type-label text-fg-muted", className)}>No reviews yet</span>;
  }

  const rating = clamp(value, 0, MAX_RATING);
  const figure = rating.toFixed(1);
  const { star, gap, figure: figureSize } = SIZES[size];
  const whole = Math.floor(rating);
  const fillWidth = whole * (star + gap) + (rating - whole) * star;

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="sr-only">{spokenRating(figure, count)}</span>
      <span aria-hidden="true" className="relative inline-flex" style={cssVars({ "--star-gap": `${gap}px` })}>
        <span className="flex gap-(--star-gap) text-line-strong">
          <StarRow isFilled={false} size={star} />
        </span>
        <span className="absolute inset-y-0 left-0 flex gap-(--star-gap) overflow-hidden text-fg" style={{ width: fillWidth }}>
          <StarRow isFilled size={star} />
        </span>
      </span>
      <span aria-hidden="true" className={cn("type-figure leading-none text-fg", figureSize)}>
        {figure}
        {count !== undefined ? <span className="text-fg-muted"> ({count})</span> : null}
      </span>
    </span>
  );
}
