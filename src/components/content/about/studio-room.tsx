import { SplitReveal } from "@/components/motion/split-reveal";
import { StudioDetails } from "@/components/support/studio-details";
import { Container, Grid, Section } from "@/components/ui/layout";
import { STUDIO_ROOM } from "@/content/studio";
import { padFigure } from "@/lib/utils";

const HEADING_ID = "studio-room-title";

/**
 * The page's one ink band: the room where everything is heard, in one sentence the studio keeps to,
 * with where it is and when it is open. Type only: cut-outs never sit on ink.
 */
export function StudioRoom({ index }: { index: number }) {
  return (
    <Section ground="ink" aria-labelledby={HEADING_ID}>
      <Container>
        <Grid className="gap-y-10 lg:gap-y-16">
          <h2
            id={HEADING_ID}
            className="col-span-4 flex items-center gap-3 self-start type-label text-fg-muted md:col-span-8 lg:col-span-3 lg:pt-[0.7em]"
          >
            <span className="type-figure text-fg">{padFigure(index)}</span>{" "}
            <span aria-hidden="true" className="h-px w-6 bg-current" />
            <span>The room</span>
          </h2>
          <figure className="col-span-4 md:col-span-8 lg:col-span-9">
            <blockquote>
              <SplitReveal as="p" className="max-w-[22ch] text-headline">
                “{STUDIO_ROOM.quote}”
              </SplitReveal>
            </blockquote>
            <figcaption className="mt-6 type-label text-fg-muted">The studio’s one rule</figcaption>
          </figure>
          <p className="col-span-4 max-w-[44ch] text-lead text-fg-muted md:col-span-4 lg:col-span-5 lg:col-start-4">
            {STUDIO_ROOM.body}
          </p>
          <StudioDetails className="col-span-4 md:col-span-4 lg:col-span-4 lg:col-start-9" />
        </Grid>
      </Container>
    </Section>
  );
}
