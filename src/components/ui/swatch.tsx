import { cn } from "@/lib/utils";

export type SwatchSize = "sm" | "md";

export interface SwatchProps {
  /** Hex from the colour key table (docs/CATALOG-PLAN.md). */
  hex: string;
  /** Colour name for screen readers ("Graphite"). Omit when visible text next to it already says it. */
  name?: string;
  isSelected?: boolean;
  size?: SwatchSize;
  className?: string;
}

const SIZES: Record<SwatchSize, { outer: string; inner: string }> = {
  sm: { outer: "size-5", inner: "size-3.5" },
  md: { outer: "size-8", inner: "size-6" },
};

/**
 * A colour key drawn as a dot with a hairline edge, so light colours stay visible on stone. The
 * selected state is a blueprint ring with a gap. Visual only: put it inside a radio label or a link
 * for interaction.
 */
export function Swatch({ hex, name, isSelected = false, size = "md", className }: SwatchProps) {
  const sizes = SIZES[size];

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full border transition-[border-color] duration-base",
        isSelected ? "border-accent-line" : "border-transparent",
        sizes.outer,
        className,
      )}
    >
      <span
        className={cn("rounded-full shadow-[inset_0_0_0_1px_var(--color-line-strong)]", sizes.inner)}
        style={{ backgroundColor: hex }}
      />
      {name ? <span className="sr-only">{name}</span> : null}
    </span>
  );
}
