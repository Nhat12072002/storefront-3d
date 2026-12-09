import type { ReactNode } from "react";

import { Container, Grid, Section } from "@/components/ui/layout";
import { SheetRule } from "@/components/ui/sheet-rule";
import { routes } from "@/config/routes";
import { TRACK_ORDER_COPY, TRACK_ORDER_NOTES } from "@/content/support";

import { SupportNotes } from "../support-notes";
import { TrackOrderProvider } from "./track-order-context";
import { TrackOrderResult } from "./track-order-result";

const HEADING_ID = "track-order-title";

export interface TrackOrderSheetProps {
  /** The lookup form, or what stands in for it while the page reads its link. */
  form: ReactNode;
}

/**
 * The order tracking page: the title, the lead and the form on the left, numbered notes on the right,
 * and the order the lookup found across the full width below.
 */
export function TrackOrderSheet({ form }: TrackOrderSheetProps) {
  return (
    <Section spacing="none" aria-labelledby={HEADING_ID} className="pt-4 pb-section md:pt-6">
      <Container>
        <SheetRule
          items={[{ label: "Home", href: routes.home() }, { label: TRACK_ORDER_COPY.title }]}
          note="Sheet — Order tracking"
          className="mb-10 md:mb-14"
        />
        <TrackOrderProvider>
          <Grid className="gap-y-16">
            <div className="col-span-4 md:col-span-5 lg:col-span-6">
              <h1 id={HEADING_ID} className="text-display">
                {TRACK_ORDER_COPY.title}
              </h1>
              <p className="mt-6 max-w-[34ch] text-lead text-fg-muted md:mt-8">{TRACK_ORDER_COPY.lead}</p>
              <div className="mt-10 max-w-[30rem] md:mt-14">{form}</div>
            </div>
            <SupportNotes
              titleId="track-order-notes"
              notes={TRACK_ORDER_NOTES}
              className="col-span-4 md:col-span-3 md:col-start-6 md:self-end lg:col-span-4 lg:col-start-9"
            />
          </Grid>
          <TrackOrderResult />
        </TrackOrderProvider>
      </Container>
    </Section>
  );
}
