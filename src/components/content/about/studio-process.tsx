import { SectionIntro } from "@/components/home/section-intro";
import { DrawLine } from "@/components/motion/draw-line";
import { REVEAL_STAGGER_MS, Reveal } from "@/components/motion/reveal";
import { Container, Section } from "@/components/ui/layout";
import { TextLink } from "@/components/ui/text-link";
import { STUDIO_PROCESS, STUDIO_PROCESS_INTRO } from "@/content/studio";
import { padFigure } from "@/lib/utils";

const HEADING_ID = "studio-process-title";

/**
 * How a piece reaches the shop, as stations on one measured line: listen, measure, live with, ship.
 * The line draws itself as the page scrolls; horizontal from md, down the left edge on phones.
 */
export function StudioProcess({ index }: { index: number }) {
  return (
    <Section aria-labelledby={HEADING_ID}>
      <Container>
        <SectionIntro
          index={index}
          label="Process"
          headingId={HEADING_ID}
          title={STUDIO_PROCESS_INTRO.title}
          intro={STUDIO_PROCESS_INTRO.intro}
        />
        <div className="relative mt-14 md:mt-20">
          <DrawLine className="absolute top-1.5 bottom-0 left-1.5 md:hidden" />
          <DrawLine orientation="horizontal" className="absolute inset-x-0 top-1.5 hidden md:block" />
          <ol className="relative grid grid-cols-1 gap-y-12 md:grid-cols-4 md:gap-x-gutter">
            {STUDIO_PROCESS.map((step, position) => (
              <Reveal as="li" key={step.title} delay={position * REVEAL_STAGGER_MS} className="relative pl-10 md:pt-12 md:pl-0">
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-0 size-3 rounded-full border border-accent-line bg-ground"
                />
                <p className="flex items-center gap-3 type-label text-accent">
                  <span className="type-figure">{padFigure(position + 1)}</span>
                  <span aria-hidden="true" className="h-px w-6 bg-current" />
                  <span>{step.when}</span>
                </p>
                <h3 className="mt-4 text-title">{step.title}</h3>
                <p className="mt-3 max-w-[34ch] text-body text-fg-muted">{step.body}</p>
                {step.link ? (
                  <TextLink href={step.link.href} variant="standalone" className="mt-3">
                    {step.link.label}
                  </TextLink>
                ) : null}
              </Reveal>
            ))}
          </ol>
        </div>
      </Container>
    </Section>
  );
}
