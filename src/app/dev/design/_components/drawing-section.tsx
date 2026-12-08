import { Check, X } from "lucide-react";

import { Annotation } from "@/components/ui/annotation";
import { DimensionLine } from "@/components/ui/dimension-line";
import { ICON_PROPS } from "@/components/ui/icon";
import { Container, Grid, Section } from "@/components/ui/layout";

import { SpeakerPlate } from "./plates";
import { SectionHeader } from "./section-header";

const DO = [
  "Dimension real measurements from the spec sheet, in millimetres.",
  "Keep to two or three callouts per picture, a few words each.",
  "Sequence the drawing: outline, then dimensions, then callouts.",
] as const;

const DO_NOT = [
  "Annotate a marketing claim or a part nobody can see.",
  "Cross a callout leader over a dimension line.",
  "Scroll-reveal a drawing that is on screen at load: use reveal=\"load\".",
] as const;

/** Milliseconds between the parts of the drawing once it is reached. */
const STEP_MS = 260;

/**
 * Speaker front view in a frame 0.92 times as tall as it is wide: the 5:4 drawing fills the top, the
 * width dimension sits under it. Positions are percentages of that frame.
 */
function SpeakerDrawing() {
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-4 border-b border-line pb-3 type-label text-fg-muted">
        <span>Fig. 02 — Bookshelf speaker, front</span>
        <span className="type-figure">1:4</span>
      </figcaption>
      <div className="@container relative mt-2 aspect-[1/0.92] text-fg">
        <SpeakerPlate className="absolute inset-x-0 top-0 aspect-[5/4] w-full" />
        <DimensionLine
          label="160 mm"
          description="Width"
          className="absolute top-[88%] left-[30%] w-[40%] -translate-y-1/2"
        />
        <DimensionLine
          label="280 mm"
          description="Height"
          orientation="vertical"
          tone="accent"
          delay={STEP_MS}
          className="absolute top-[5.43%] left-[80%] h-[76.09%] -translate-x-1/2"
        />
        {/* Callouts need the width of a tablet; leaders in cqw clear the cabinet at every plate width. */}
        <Annotation
          label="Tweeter"
          detail="Silk dome"
          x={50}
          y={22.3}
          side="left"
          delay={STEP_MS * 2}
          leaderClassName="w-[20cqw]"
          className="invisible md:visible"
        />
        <Annotation
          label="Woofer"
          detail="Paper cone"
          x={36.4}
          y={59.7}
          side="left"
          delay={STEP_MS * 3}
          leaderClassName="w-[8cqw]"
          className="invisible md:visible"
        />
      </div>
    </figure>
  );
}

function RuleList({ title, items, isDo }: { title: string; items: readonly string[]; isDo: boolean }) {
  const Icon = isDo ? Check : X;
  return (
    <div>
      <h3 className="type-label text-fg-muted">{title}</h3>
      <ul className="mt-4 flex flex-col">
        {items.map((item) => (
          <li key={item} className="flex gap-3 border-t border-line py-4 text-small">
            <Icon {...ICON_PROPS} className={isDo ? "mt-0.5 size-4 shrink-0 text-success" : "mt-0.5 size-4 shrink-0 text-error"} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DrawingSection() {
  return (
    <Section ground="surface" aria-labelledby="drawing-title">
      <Container>
        <SectionHeader
          index={10}
          label="Drawing"
          headingId="drawing-title"
          title="Annotate like an engineer, not a brochure."
          intro="Dimension lines and callouts come from technical drawings. They draw themselves when reached and carry real figures only."
        />
        <Grid className="gap-y-12">
          <div className="col-span-4 md:col-span-8 lg:col-span-7">
            <SpeakerDrawing />
          </div>
          <div className="col-span-4 flex flex-col gap-10 md:col-span-8 lg:col-span-4 lg:col-start-9">
            <RuleList title="Do" items={DO} isDo />
            <RuleList title="Do not" items={DO_NOT} isDo={false} />
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
