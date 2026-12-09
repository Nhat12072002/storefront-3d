import { ArrowRight } from "lucide-react";

import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { Container, Grid, Section } from "@/components/ui/layout";
import { routes } from "@/config/routes";
import { CONTACT_COPY } from "@/content/support";

import { StudioDetails } from "./studio-details";

const HEADING_ID = "ask-the-studio-title";

export interface AskTheStudioProps {
  /** Mono line above the heading ("Not answered here?"). */
  eyebrow: string;
  /** Where the contact link leads, with a topic chosen when it helps (`/contact?topic=order`). */
  contactHref?: string;
}

/**
 * The band that closes a help page: who to write to when the page did not answer, when they read it,
 * and the studio's details beside the way to the contact form.
 */
export function AskTheStudio({ eyebrow, contactHref = routes.contact() }: AskTheStudioProps) {
  return (
    <Section ground="surface" spacing="compact" aria-labelledby={HEADING_ID}>
      <Container>
        <Grid className="gap-y-10">
          <div className="col-span-4 flex flex-col gap-5 md:col-span-8 lg:col-span-6">
            <p className="type-label text-accent">{eyebrow}</p>
            <h2 id={HEADING_ID} className="max-w-[16ch] text-headline">
              Write to the studio.
            </h2>
            <p className="max-w-[44ch] text-lead text-fg-muted">{CONTACT_COPY.responseNote}</p>
          </div>
          <div className="col-span-4 flex flex-col gap-8 self-end md:col-span-8 lg:col-span-5 lg:col-start-8">
            <StudioDetails />
            <div>
              <ButtonLink href={contactHref} size="lg" iconEnd={<ArrowRight {...ICON_PROPS} className="size-4" />}>
                Contact the studio
              </ButtonLink>
            </div>
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
