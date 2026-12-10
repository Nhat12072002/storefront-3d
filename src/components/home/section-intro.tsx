import type { ReactNode } from "react";

import { DrawLine } from "@/components/motion/draw-line";
import { SplitReveal } from "@/components/motion/split-reveal";
import { Grid } from "@/components/ui/layout";
import { SectionLabel } from "@/components/ui/section-label";
import { cn } from "@/lib/utils";

export interface SectionIntroProps {
  /** Position of the section on the home page, from 1: rendered as "01 — Range". */
  index: number;
  /** One or two words for the mono label. */
  label: string;
  /** Id of the h2, for the section's aria-labelledby. */
  headingId: string;
  title: ReactNode;
  intro?: ReactNode;
  /** A link or a control at the far end of the heading row ("Shop all", gallery arrows). */
  aside?: ReactNode;
  className?: string;
}

/**
 * The opening of every home section. A blueprint hairline falls through the section's top margin
 * onto the numbered label and hands it the colour (line-carries-colour); the heading then rises
 * line by line. Label in the first three columns, heading from the fourth: the page's left edge
 * reads as one column of numbers from section to section.
 */
export function SectionIntro({ index, label, headingId, title, intro, aside, className }: SectionIntroProps) {
  return (
    <Grid className={cn("gap-y-6", className)}>
      <div className="relative col-span-4 self-start md:col-span-8 lg:col-span-3 lg:pt-[0.7em]">
        <DrawLine className="absolute bottom-full left-0 mb-4 h-14 md:mb-5 md:h-28" />
        <SectionLabel index={index} title={label} />
      </div>
      <div className={cn("col-span-4 md:col-span-8", aside ? "lg:col-span-6" : "lg:col-span-9")}>
        <SplitReveal as="h2" id={headingId} className="max-w-[16ch] text-headline">
          {title}
        </SplitReveal>
        {intro ? <p className="mt-6 max-w-[48ch] text-lead text-fg-muted md:mt-8">{intro}</p> : null}
      </div>
      {aside ? (
        <div className="col-span-4 flex items-end md:col-span-8 lg:col-span-3 lg:justify-end">{aside}</div>
      ) : null}
    </Grid>
  );
}
