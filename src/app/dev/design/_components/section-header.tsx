import type { ReactNode } from "react";

import { DrawLine } from "@/components/motion/draw-line";
import { SplitReveal } from "@/components/motion/split-reveal";
import { Grid } from "@/components/ui/layout";
import { SectionLabel } from "@/components/ui/section-label";

export interface SectionHeaderProps {
  index: number;
  /** One or two words for the mono label. */
  label: string;
  /** Id of the h2, for the section's aria-labelledby. */
  headingId: string;
  title: ReactNode;
  intro?: ReactNode;
}

/**
 * The opening of every section on this sheet, and the pattern pages should copy: a DrawLine falls
 * from the section's top margin onto the numbered label and inks it, then the heading rises line by line.
 */
export function SectionHeader({ index, label, headingId, title, intro }: SectionHeaderProps) {
  return (
    <Grid className="mb-12 gap-y-6 md:mb-20">
      <div className="relative col-span-4 self-start md:col-span-8 lg:col-span-3 lg:pt-[0.6em]">
        <DrawLine className="absolute bottom-full left-0 mb-3 h-10 md:mb-4 md:h-24" />
        <SectionLabel index={index} title={label} />
      </div>
      <div className="col-span-4 md:col-span-8 lg:col-span-9">
        <SplitReveal as="h2" id={headingId} className="max-w-[20ch] text-headline">
          {title}
        </SplitReveal>
        {intro ? <p className="mt-6 max-w-[58ch] text-lead text-fg-muted">{intro}</p> : null}
      </div>
    </Grid>
  );
}
