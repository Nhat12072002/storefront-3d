import { ArrowDown } from "lucide-react";

import { CountUp } from "@/components/motion/count-up";
import { LineReveal } from "@/components/motion/line-reveal";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { Container, Grid, Section } from "@/components/ui/layout";
import { Wordmark } from "@/components/ui/wordmark";

import { DriverPlate } from "./driver-plate";

const FIGURES = [
  { label: "Grounds", value: 4 },
  { label: "Type steps", value: 10 },
  { label: "Columns", value: 12 },
  { label: "Accent colours", value: 1 },
] as const;

/** Milliseconds: the headline follows the wordmark, the copy follows the headline. */
const HEADLINE_DELAY_MS = 350;
const COPY_DELAY_MS = 650;

export function DesignHero() {
  return (
    <Section spacing="none" aria-labelledby="design-title" className="overflow-x-clip pt-6 pb-section md:pt-8">
      <Container>
        <div className="flex items-baseline justify-between gap-6 border-b border-line pb-4 type-label text-fg-muted">
          <span>Design system</span>
          <span className="hidden sm:inline">Measured sound</span>
          <span className="type-figure">Rev. 1.0 — 2026</span>
        </div>

        <Grid className="mt-10 gap-y-12 md:mt-14 lg:gap-y-16">
          <div className="col-span-4 md:col-span-8 lg:col-span-12">
            <Wordmark className="text-display-xl" />
          </div>

          <div className="col-span-4 md:col-span-8 lg:col-span-6 lg:pt-4">
            <LineReveal
              as="h1"
              id="design-title"
              lines={["A design system", "for measured sound."]}
              delay={HEADLINE_DELAY_MS}
              className="text-headline"
            />
            <p className="mt-8 max-w-[46ch] animate-rise text-lead text-fg-muted" style={{ animationDelay: `${COPY_DELAY_MS}ms` }}>
              The tokens, components and motion rules behind SOTTO, shown on every ground they are allowed on.
              docs/DESIGN.md says when to use which.
            </p>
            <div className="mt-10 flex animate-rise flex-wrap gap-3" style={{ animationDelay: `${COPY_DELAY_MS + 120}ms` }}>
              <ButtonLink href="#principles" size="lg" iconEnd={<ArrowDown {...ICON_PROPS} className="size-4" />}>
                Read the principles
              </ButtonLink>
              <ButtonLink href="#actions" variant="secondary" size="lg">
                See the components
              </ButtonLink>
            </div>
          </div>

          <DriverPlate className="col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-7" />
        </Grid>

        <dl className="mt-16 grid grid-cols-2 gap-x-gutter gap-y-8 border-t border-line pt-6 md:mt-24 md:grid-cols-4">
          {FIGURES.map((figure) => (
            <div key={figure.label}>
              <dt className="type-label text-fg-muted">{figure.label}</dt>
              <dd className="mt-3 text-title font-light">
                <CountUp value={figure.value} />
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </Section>
  );
}
