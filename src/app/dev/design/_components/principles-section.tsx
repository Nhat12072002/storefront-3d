import { REVEAL_STAGGER_MS, Reveal } from "@/components/motion/reveal";
import { Container, Grid, Section } from "@/components/ui/layout";

import { SectionHeader } from "./section-header";

const PRINCIPLES = [
  {
    title: "The product is the picture",
    text: "Cut-outs stand on stone, surface or blueprint at full size. No frames, no captions, no placeholder boxes.",
  },
  {
    title: "Blueprint means action",
    text: "The one accent marks what can be pressed, what has focus and the line that carries colour. It is never decoration.",
  },
  {
    title: "Measure, then label",
    text: "Mono labels carry figures, specs and section numbers. Dimension lines appear only where a real measurement exists.",
  },
  {
    title: "Hairlines, not boxes",
    text: "Structure comes from 1 px rules and the column grid. No shadows, no blur, corners of 2 px at most.",
  },
  {
    title: "Motion explains",
    text: "Things rise into place once and lines draw to show an order. Nothing loops, and reduced motion is always honoured.",
  },
  {
    title: "Plain words",
    text: "Headings name things and buttons say what they do. Sentence case, one fact worded one way, no exclamation marks.",
  },
] as const;

export function PrinciplesSection() {
  return (
    <Section id="principles" aria-labelledby="principles-title">
      <Container>
        <SectionHeader
          index={1}
          label="Principles"
          headingId="principles-title"
          title="Quiet grounds, exact details, one accent."
          intro="SOTTO sells sound you keep close. The interface stays out of the way so the products and the facts about them can speak."
        />
        <Grid as="ol" className="gap-y-12 lg:gap-y-16">
          {PRINCIPLES.map((principle, index) => (
            <Reveal
              key={principle.title}
              as="li"
              delay={(index % 3) * REVEAL_STAGGER_MS}
              className="col-span-4 border-t border-line pt-5 lg:col-span-4"
            >
              <p className="type-label text-fg-muted">
                <span className="type-figure">P.{String(index + 1).padStart(2, "0")}</span>
              </p>
              <h3 className="mt-6 text-title-sm">{principle.title}</h3>
              <p className="mt-3 max-w-[40ch] text-body text-fg-muted">{principle.text}</p>
            </Reveal>
          ))}
        </Grid>
      </Container>
    </Section>
  );
}
