import { cn } from "@/lib/utils";

const INDEX_DIGITS = 2;

export interface SectionLabelProps {
  /** Position of the section on the page, from 1. Rendered as "01". */
  index: number;
  /** One or two words ("Sound", "Materials"). */
  title: string;
  /** Receiver id for a DrawLine that names it explicitly. */
  id?: string;
  className?: string;
}

/**
 * The numbered mono label above a section heading: "01 — Sound". It is a receiver of the
 * line-carries-colour moment: when a DrawLine above it finishes drawing it sets `data-inked`, and
 * the number, tick and title take the blueprint. Without a DrawLine it stays ink and muted.
 */
export function SectionLabel({ index, title, id, className }: SectionLabelProps) {
  const number = String(index).padStart(INDEX_DIGITS, "0");

  return (
    <p
      id={id}
      data-line-receiver=""
      className={cn(
        "group/label type-label flex items-center gap-3 text-fg-muted transition-colors duration-slow ease-out data-inked:text-accent",
        className,
      )}
    >
      <span className="type-figure text-fg transition-colors duration-slow ease-out group-data-inked/label:text-accent">
        {number}
      </span>
      <span
        aria-hidden="true"
        className="h-px w-6 bg-current transition-[width] duration-slow ease-out group-data-inked/label:w-10"
      />
      <span>{title}</span>
    </p>
  );
}
