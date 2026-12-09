import { SectionIntro } from "@/components/home/section-intro";
import { REVEAL_STAGGER_MS, Reveal } from "@/components/motion/reveal";
import { Container, Grid, Section } from "@/components/ui/layout";
import { STUDIO_PRINCIPLES, STUDIO_PRINCIPLES_INTRO } from "@/content/studio";
import { padFigure } from "@/lib/utils";

const HEADING_ID = "studio-principles-title";

/** The four rules a piece has to meet before it is stocked, numbered like the notes of a drawing. */
export function StudioPrinciples({ index }: { index: number }) {
  return (
    <Section aria-labelledby={HEADING_ID}>
      <Container>
        <SectionIntro
          index={index}
          label="Principles"
          headingId={HEADING_ID}
          title={STUDIO_PRINCIPLES_INTRO.title}
          intro={STUDIO_PRINCIPLES_INTRO.intro}
        />
        <Grid as="ol" className="mt-14 gap-y-12 md:mt-20">
          {STUDIO_PRINCIPLES.map((principle, position) => (
            <Reveal
              as="li"
              key={principle.title}
              delay={position * REVEAL_STAGGER_MS}
              className="col-span-4 flex flex-col gap-4 border-t border-line pt-5 lg:col-span-3"
            >
              <span className="type-figure text-label text-accent">{padFigure(position + 1)}</span>
              <h3 className="max-w-[16ch] text-title-sm">{principle.title}</h3>
              <p className="max-w-[40ch] text-body text-fg-muted">{principle.body}</p>
            </Reveal>
          ))}
        </Grid>
      </Container>
    </Section>
  );
}
