import { Accordion } from "@/components/ui/accordion";
import { Container, Grid, Section } from "@/components/ui/layout";
import { Skeleton } from "@/components/ui/skeleton";
import { SpecList } from "@/components/ui/spec-list";
import { Spinner } from "@/components/ui/spinner";
import { Tabs } from "@/components/ui/tabs";
import { POLICIES, STORE } from "@/config/store";

import { OverlaysDemo } from "./overlays-demo";
import { SectionHeader } from "./section-header";
import { SpecimenRow } from "./specimen-row";

const FAQ_ITEMS = [
  {
    id: "faq-returns",
    title: "How do returns work?",
    content: `Send any product back within ${POLICIES.returnWindowDays} days of delivery. The returns policy lists the steps.`,
  },
  {
    id: "faq-warranty",
    title: "What does the warranty cover?",
    content: `Every product has a ${POLICIES.warrantyYears}-year warranty against faults in materials and workmanship.`,
  },
  {
    id: "faq-listening",
    title: "Can I listen before I buy?",
    content: `Yes. The listening room in ${STORE.studio.district} is open ${STORE.studio.hours}.`,
  },
] as const;

const TAB_ITEMS = [
  {
    value: "sound",
    label: "Sound",
    content: (
      <p className="max-w-[56ch] text-body text-fg-muted">
        A neutral tuning with a gentle lift below 100 Hz. Long sessions stay comfortable because the treble is even.
      </p>
    ),
  },
  {
    value: "specs",
    label: "Specs",
    content: (
      <SpecList
        items={[
          { term: "Frequency response", value: "5 Hz – 40 kHz" },
          { term: "Sensitivity", value: "104 dB" },
        ]}
      />
    ),
  },
  {
    value: "box",
    label: "In the box",
    content: <p className="text-body text-fg-muted">Hard case, 1.2 m cable, USB-C charging cable.</p>,
  },
] as const;

function CardSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="aspect-[4/5] w-full" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/3" />
    </div>
  );
}

export function OverlaysSection() {
  return (
    <Section aria-labelledby="overlays-title">
      <Container>
        <SectionHeader
          index={8}
          label="Overlays & feedback"
          headingId="overlays-title"
          title="Say what happened, then get out of the way."
          intro="Dialogs and drawers trap focus, lock the scroll and return focus on close. Toasts confirm in the live region and pause while you read them."
        />
        <OverlaysDemo />
        <SpecimenRow label="Tabs">
          <Tabs label="Product details" items={TAB_ITEMS} className="w-full max-w-2xl" />
        </SpecimenRow>
        <SpecimenRow label="Accordion">
          <Accordion items={FAQ_ITEMS} name="design-faq" isNumbered className="w-full max-w-2xl" />
        </SpecimenRow>
        <SpecimenRow label="Loading">
          <Grid className="w-full gap-y-8">
            <div className="col-span-2 md:col-span-3 lg:col-span-3">
              <CardSkeleton />
            </div>
            <div className="col-span-2 md:col-span-3 lg:col-span-3">
              <CardSkeleton />
            </div>
            <p className="col-span-4 flex items-center gap-3 self-center text-small text-fg-muted md:col-span-2 lg:col-span-4">
              <Spinner label="Loading reviews" />
              <span aria-hidden="true">Loading reviews</span>
            </p>
          </Grid>
        </SpecimenRow>
      </Container>
    </Section>
  );
}
