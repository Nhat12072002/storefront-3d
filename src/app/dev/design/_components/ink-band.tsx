import { ArrowRight } from "lucide-react";

import { SplitReveal } from "@/components/motion/split-reveal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { Container, Grid, Section } from "@/components/ui/layout";
import { Price } from "@/components/ui/price";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";

import { SectionHeader } from "./section-header";

const SOTTO_ONE_CENTS = 44_900;

/** The ink editorial band: the same components as everywhere, with the roles swapped by the ground. */
export function InkBand() {
  return (
    <Section ground="ink" aria-labelledby="ink-title">
      <Container>
        <SectionHeader
          index={11}
          label="Ink band"
          headingId="ink-title"
          title="An editorial pause in ink."
          intro="Use one ink band per page for a story, a quote or a featured product. Text turns paper, the accent turns soft blueprint, and nothing else changes."
        />
        <Grid className="gap-y-12">
          <figure className="col-span-4 md:col-span-8 lg:col-span-8">
            <SplitReveal as="blockquote" className="text-headline">
              Good equipment disappears. You stop hearing the headphones and start hearing the room.
            </SplitReveal>
            <figcaption className="mt-8 type-label text-fg-muted">From the listening room, {STORE.studio.district}</figcaption>
          </figure>
          <div className="col-span-4 flex flex-col gap-6 border-t border-line pt-6 md:col-span-8 lg:col-span-3 lg:col-start-10 lg:self-end">
            <div className="flex items-center gap-3">
              <p className="text-title-sm">Sotto One</p>
              <Badge tone="accent">New</Badge>
            </div>
            <Price amount={SOTTO_ONE_CENTS} size="lg" />
            <ButtonLink
              href={routes.product("sotto-one")}
              variant="secondary"
              iconEnd={<ArrowRight {...ICON_PROPS} className="size-4" />}
            >
              View Sotto One
            </ButtonLink>
            <TextLink href={routes.about()} variant="standalone">
              About the studio
            </TextLink>
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
