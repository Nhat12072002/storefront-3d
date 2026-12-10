import type { ReactNode } from "react";

import { DrawLine } from "@/components/motion/draw-line";
import { SplitReveal } from "@/components/motion/split-reveal";
import { SectionLabel } from "@/components/ui/section-label";
import { cn } from "@/lib/utils";

export interface SectionHeadingProps {
  /** Position of the section on the page, from 1 ("01"). */
  index: number;
  /** One or two words for the mono label. */
  label: string;
  /** Id of the h2, for the section's aria-labelledby. */
  headingId: string;
  title: ReactNode;
  intro?: ReactNode;
  className?: string;
}

/**
 * The opening of every section below the product stage: a blueprint hairline falls from the
 * section's top margin onto the numbered label and inks it ("the line carries the colour"), then
 * the heading rises line by line.
 */
export function SectionHeading({ index, label, headingId, title, intro, className }: SectionHeadingProps) {
  return (
    <div className={cn("relative", className)}>
      <DrawLine className="absolute bottom-full left-0 mb-3 h-12 md:mb-4 md:h-24" />
      <SectionLabel index={index} title={label} />
      <SplitReveal as="h2" id={headingId} className="mt-6 max-w-[16ch] text-headline md:mt-8">
        {title}
      </SplitReveal>
      {intro ? <p className="mt-6 max-w-[44ch] text-lead text-fg-muted md:mt-8">{intro}</p> : null}
    </div>
  );
}
