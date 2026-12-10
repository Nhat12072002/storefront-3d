import type { ReactNode } from "react";

import { Container, Grid, Section } from "@/components/ui/layout";
import { SheetRule } from "@/components/ui/sheet-rule";
import { Skeleton } from "@/components/ui/skeleton";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { CONTACT_COPY, SELF_SERVICE_LINKS } from "@/content/support";
import { cn } from "@/lib/utils";

import { FieldSkeleton, FormSkeleton } from "../form-skeleton";
import { StudioDetails } from "../studio-details";

const HEADING_ID = "contact-title";

/** Who reads the messages and when, then the pages that answer most of them before anyone writes. */
function ContactAside({ className }: { className?: string }) {
  return (
    <aside aria-labelledby="contact-studio-title" className={cn("flex flex-col gap-14", className)}>
      <div>
        <h2 id="contact-studio-title" className="pb-3 type-label text-fg-muted">
          The studio
        </h2>
        <StudioDetails />
        <p className="mt-5 max-w-[38ch] text-small text-fg-muted">{CONTACT_COPY.responseNote}</p>
        <p className="mt-5 flex max-w-[38ch] flex-col gap-1 border-l-2 border-accent-line pl-4 text-small text-fg-muted">
          <span className="type-label text-fg">Demo store</span>
          <span>Messages are stored in this demo’s database, but no reply is sent.</span>
        </p>
      </div>
      <nav aria-labelledby="contact-before-title">
        <h2 id="contact-before-title" className="pb-3 type-label text-fg-muted">
          Before you write
        </h2>
        <ul className="border-t border-line">
          {SELF_SERVICE_LINKS.map((link) => (
            <li key={link.href} className="border-b border-line">
              <TextLink href={link.href} variant="standalone" className="w-full justify-between py-1.5">
                {link.label}
              </TextLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}

export interface ContactSheetProps {
  /** The contact form, or what stands in for it while the page reads its link and the visitor. */
  form: ReactNode;
}

/**
 * The contact page: the title, the lead and the form across most of the sheet, and beside it the
 * studio's details, when messages are read and where most answers already are. The aside stays in
 * view beside the form on wide screens.
 */
export function ContactSheet({ form }: ContactSheetProps) {
  return (
    <Section spacing="none" aria-labelledby={HEADING_ID} className="pt-4 pb-section md:pt-6">
      <Container>
        <SheetRule
          items={[{ label: "Home", href: routes.home() }, { label: "Contact" }]}
          note="Sheet — Contact"
          className="mb-10 md:mb-14"
        />
        <Grid className="gap-y-20">
          <div className="col-span-4 md:col-span-8 lg:col-span-7">
            <h1 id={HEADING_ID} className="max-w-[12ch] text-display">
              {CONTACT_COPY.title}
            </h1>
            <p className="mt-6 max-w-[40ch] text-lead text-fg-muted md:mt-8">{CONTACT_COPY.lead}</p>
            <div className="mt-12 md:mt-16">{form}</div>
          </div>
          <ContactAside className="col-span-4 md:col-span-8 lg:sticky lg:top-28 lg:col-span-4 lg:col-start-9 lg:self-start" />
        </Grid>
      </Container>
    </Section>
  );
}

/** The contact form in waiting: name and email, the four topics, the order number and the message. */
export function ContactFormSkeleton() {
  return (
    <FormSkeleton className="gap-8" buttonClassName="sm:w-60">
      <div className="grid gap-6 sm:grid-cols-2 sm:gap-x-gutter">
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="mb-2 h-5 w-20" />
        <div className="grid gap-2 sm:grid-cols-2">
          {[0, 1, 2, 3].map((topic) => (
            <Skeleton key={topic} className="h-20 w-full" />
          ))}
        </div>
      </div>
      <FieldSkeleton />
      <FieldSkeleton isTall />
    </FormSkeleton>
  );
}
