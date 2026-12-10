import { ArrowRight } from "lucide-react";

import { SplitReveal } from "@/components/motion/split-reveal";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { Container, Grid, Section } from "@/components/ui/layout";
import { TextLink } from "@/components/ui/text-link";
import { STUDIO_NEXT } from "@/content/studio";

const HEADING_ID = "studio-next-title";

/** Where the page leads: the range itself, or a word with the studio before choosing. */
export function StudioNext() {
  return (
    <Section aria-labelledby={HEADING_ID}>
      <Container>
        <Grid className="gap-y-10 lg:items-end">
          <div className="col-span-4 md:col-span-8 lg:col-span-7">
            <SplitReveal as="h2" id={HEADING_ID} className="max-w-[16ch] text-headline">
              {STUDIO_NEXT.title}
            </SplitReveal>
            <p className="mt-6 max-w-[44ch] text-lead text-fg-muted md:mt-8">{STUDIO_NEXT.intro}</p>
          </div>
          <div className="col-span-4 flex flex-wrap items-center gap-x-8 gap-y-4 md:col-span-8 lg:col-span-4 lg:col-start-9 lg:justify-end">
            <ButtonLink href={STUDIO_NEXT.shop.href} size="lg" iconEnd={<ArrowRight {...ICON_PROPS} className="size-4" />}>
              {STUDIO_NEXT.shop.label}
            </ButtonLink>
            <TextLink href={STUDIO_NEXT.ask.href} variant="standalone">
              {STUDIO_NEXT.ask.label}
            </TextLink>
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
