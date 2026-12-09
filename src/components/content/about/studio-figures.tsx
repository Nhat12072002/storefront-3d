import { SectionIntro } from "@/components/home/section-intro";
import { CountUp } from "@/components/motion/count-up";
import { Container, Section } from "@/components/ui/layout";
import { STUDIO_FIGURES_INTRO } from "@/content/studio";

import type { StudioFigure } from "./about-data";

const HEADING_ID = "studio-figures-title";

/**
 * The range counted from the shop as it stands: pieces, makers and colourways, each with one line
 * that puts it in proportion. The numbers count up when they come into view.
 */
export function StudioFigures({ index, figures }: { index: number; figures: readonly StudioFigure[] }) {
  return (
    <Section ground="surface" aria-labelledby={HEADING_ID}>
      <Container>
        <SectionIntro
          index={index}
          label="Figures"
          headingId={HEADING_ID}
          title={STUDIO_FIGURES_INTRO.title}
          intro={STUDIO_FIGURES_INTRO.intro}
        />
        <dl className="mt-14 grid grid-cols-1 gap-y-12 md:mt-20 md:grid-cols-3 md:gap-x-gutter">
          {figures.map((figure) => (
            <div key={figure.label} className="flex flex-col border-t border-line pt-5">
              <dt className="order-2 mt-6 type-label text-fg">{figure.label}</dt>
              <dd className="order-1 text-display-xl">
                <CountUp value={figure.value} />
              </dd>
              <dd className="order-3 mt-2 text-small text-fg-muted">{figure.detail}</dd>
            </div>
          ))}
        </dl>
      </Container>
    </Section>
  );
}
