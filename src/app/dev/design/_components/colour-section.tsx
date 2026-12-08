import { REVEAL_STAGGER_MS, Reveal } from "@/components/motion/reveal";
import { Container, Grid, Section, groundClass, type Ground } from "@/components/ui/layout";
import { cn } from "@/lib/utils";

import { SectionHeader } from "./section-header";

interface GroundSpec {
  ground: Ground;
  name: string;
  hex: string;
  use: string;
  /** WCAG contrast of text, muted text and accent text on this ground. */
  ratios: { text: string; muted: string; accent: string };
}

const GROUNDS: readonly GroundSpec[] = [
  {
    ground: "stone",
    name: "Stone",
    hex: "#DFDEDB",
    use: "The page. Product cut-outs are rendered for it.",
    ratios: { text: "11.4", muted: "5.5", accent: "5.9" },
  },
  {
    ground: "surface",
    name: "Surface",
    hex: "#D3D2CE",
    use: "Fields, quiet bands and the product stage.",
    ratios: { text: "10.2", muted: "4.9", accent: "5.2" },
  },
  {
    ground: "ink",
    name: "Ink",
    hex: "#26251E",
    use: "Editorial bands, toasts and the skip link.",
    ratios: { text: "13.6", muted: "5.9", accent: "6.6" },
  },
  {
    ground: "blueprint",
    name: "Blueprint",
    hex: "#2456D6",
    use: "The accent. One band per page at most.",
    ratios: { text: "5.5", muted: "4.9", accent: "5.5" },
  },
];

const PALETTE = [
  { token: "paper", hex: "#F2F1ED", swatch: "bg-paper" },
  { token: "ink-muted", hex: "#58564F", swatch: "bg-ink-muted" },
  { token: "ink-raised", hex: "#33322A", swatch: "bg-ink-raised" },
  { token: "paper-muted", hex: "#A3A199", swatch: "bg-paper-muted" },
  { token: "blueprint-strong", hex: "#1E47B8", swatch: "bg-blueprint-strong" },
  { token: "blueprint-soft", hex: "#8FA8F2", swatch: "bg-blueprint-soft" },
  { token: "blueprint-mist", hex: "#DFE4F6", swatch: "bg-blueprint-mist" },
  { token: "control-on-light", hex: "#66645D", swatch: "bg-control-on-light" },
  { token: "success-on-light", hex: "#36603A", swatch: "bg-success-on-light" },
  { token: "warning-on-light", hex: "#7D4B00", swatch: "bg-warning-on-light" },
  { token: "error-on-light", hex: "#93331D", swatch: "bg-error-on-light" },
  { token: "scrim", hex: "Ink 56%", swatch: "bg-scrim" },
] as const;

function GroundTile({ spec }: { spec: GroundSpec }) {
  return (
    <div className={cn(groundClass(spec.ground), "flex min-h-80 flex-col justify-between rounded-xs border border-line p-5 md:p-6")}>
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-title-sm">{spec.name}</p>
        <p className="type-label type-figure text-fg-muted">{spec.hex}</p>
      </div>
      <div>
        <p className="text-display leading-none font-light">Aa</p>
        <p className="mt-4 text-small text-fg-muted">{spec.use}</p>
        <dl className="mt-5 grid grid-cols-3 border-t border-line pt-3 type-label">
          <div>
            <dt className="text-fg-muted">Text</dt>
            <dd className="mt-1 type-figure">{spec.ratios.text}:1</dd>
          </div>
          <div>
            <dt className="text-fg-muted">Muted</dt>
            <dd className="mt-1 type-figure">{spec.ratios.muted}:1</dd>
          </div>
          <div>
            <dt className="text-accent">Accent</dt>
            <dd className="mt-1 type-figure">{spec.ratios.accent}:1</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export function ColourSection() {
  return (
    <Section aria-labelledby="colour-title">
      <Container>
        <SectionHeader
          index={2}
          label="Colour"
          headingId="colour-title"
          title="Four grounds and a blueprint line."
          intro="Components never name a palette colour. They use roles (fg, fg-muted, line, accent, field) and each ground swaps the roles, so one button reads right on stone, ink and blueprint."
        />
        <Grid className="gap-y-gutter">
          {GROUNDS.map((spec, index) => (
            <Reveal key={spec.ground} delay={index * REVEAL_STAGGER_MS} className="col-span-4 md:col-span-4 lg:col-span-3">
              <GroundTile spec={spec} />
            </Reveal>
          ))}
        </Grid>
        <h3 className="mt-16 type-label text-fg-muted md:mt-24">Derived palette</h3>
        <ul className="mt-6 grid grid-cols-2 gap-x-gutter gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {PALETTE.map((entry) => (
            <li key={entry.token} className="flex items-center gap-3">
              <span aria-hidden="true" className={cn("size-10 shrink-0 rounded-xs border border-line", entry.swatch)} />
              <span className="min-w-0">
                <span className="block truncate type-label">{entry.token}</span>
                <span className="block type-label type-figure text-fg-muted">{entry.hex}</span>
              </span>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}
