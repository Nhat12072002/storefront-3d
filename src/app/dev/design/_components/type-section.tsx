import { Reveal } from "@/components/motion/reveal";
import { Container, Section } from "@/components/ui/layout";
import { POLICIES } from "@/config/store";

import { SectionHeader } from "./section-header";

const TYPE_STEPS = [
  { step: "display-xl", range: "56 → 188", weight: "250", sample: "Listen.", className: "text-display-xl" },
  { step: "display", range: "44 → 120", weight: "300", sample: "Measured sound", className: "text-display" },
  { step: "headline", range: "34 → 68", weight: "300", sample: "Headphones to keep close", className: "text-headline" },
  { step: "title", range: "26 → 40", weight: "400", sample: "Sotto One in graphite", className: "text-title" },
  { step: "title-sm", range: "20 → 26", weight: "400", sample: "Choose a colour", className: "text-title-sm" },
  {
    step: "lead",
    range: "18 → 22",
    weight: "400",
    sample: "Chosen and tested in our listening room in Vesterbro, Copenhagen.",
    className: "text-lead",
  },
  {
    step: "body",
    range: "16 → 17",
    weight: "400",
    sample: "Closed-back headphones keep the sound in and the room out. Choose them for travel and open offices.",
    className: "text-body",
  },
  {
    step: "small",
    range: "14 → 15",
    weight: "400",
    sample: `Returns are free within ${POLICIES.returnWindowDays} days of delivery.`,
    className: "text-small",
  },
  { step: "caption", range: "13", weight: "400", sample: "Colour shown: Graphite.", className: "text-caption" },
  { step: "label · mono", range: "12", weight: "450", sample: "Driver Ø 40 mm — 32 ohms", className: "type-label" },
] as const;

export function TypeSection() {
  return (
    <Section ground="surface" aria-labelledby="type-title">
      <Container>
        <SectionHeader
          index={3}
          label="Type"
          headingId="type-title"
          title="Reddit Sans speaks, Reddit Mono measures."
          intro="Ten fluid steps from 390 to 1440 px, set with clamp(). Use only these steps: a size in between is a bug."
        />
        <ol className="border-b border-line">
          {TYPE_STEPS.map((entry) => (
            <Reveal
              key={entry.step}
              as="li"
              variant="fade"
              className="grid grid-cols-1 gap-3 border-t border-line py-6 md:grid-cols-[12rem_1fr] md:gap-gutter md:py-8 lg:grid-cols-[16rem_1fr]"
            >
              <p className="flex gap-4 type-label text-fg-muted md:flex-col md:gap-1">
                <span className="text-fg">{entry.step}</span>
                <span className="type-figure">{entry.range} px</span>
                <span className="type-figure">wght {entry.weight}</span>
              </p>
              <p className={`${entry.className} min-w-0 break-words`}>{entry.sample}</p>
            </Reveal>
          ))}
        </ol>
        <p className="mt-10 max-w-[64ch] text-small text-fg-muted">
          Figures, prices, specs and SKUs use the mono face with tabular digits:{" "}
          <span className="type-figure text-fg">$349.00 · 0.02% THD · 104 dB</span>.
        </p>
      </Container>
    </Section>
  );
}
