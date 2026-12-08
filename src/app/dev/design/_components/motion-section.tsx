import { CountUp } from "@/components/motion/count-up";
import { DrawLine } from "@/components/motion/draw-line";
import { ImageReveal, type ImageRevealEdge } from "@/components/motion/image-reveal";
import { Parallax } from "@/components/motion/parallax";
import { REVEAL_STAGGER_MS } from "@/components/motion/reveal";
import { DURATION, EASE, type CubicBezier } from "@/components/motion/tokens";
import { Container, Grid, Section, groundClass, type Ground } from "@/components/ui/layout";
import { SectionLabel } from "@/components/ui/section-label";
import { cn } from "@/lib/utils";

import { BudsPlate, SpeakerPlate, TurntablePlate } from "./plates";
import { SectionHeader } from "./section-header";
import { SpecimenRow } from "./specimen-row";

const MS_PER_SECOND = 1000;

const DURATIONS = [
  { token: "fast", seconds: DURATION.fast, use: "Hover colour, press" },
  { token: "base", seconds: DURATION.base, use: "Component state changes" },
  { token: "slow", seconds: DURATION.slow, use: "Overlays, tab indicator" },
  { token: "reveal", seconds: DURATION.reveal, use: "Scroll reveals" },
  { token: "draw", seconds: DURATION.draw, use: "Lines, wordmark, plots" },
] as const;

const CURVES: ReadonlyArray<{ token: string; points: Readonly<CubicBezier> }> = [
  { token: "standard", points: EASE.standard },
  { token: "out", points: EASE.out },
  { token: "in", points: EASE.in },
  { token: "in-out", points: EASE.inOut },
  { token: "draw", points: EASE.draw },
];

const REVEAL_TILES: ReadonlyArray<{ from: ImageRevealEdge; ground: Ground; Plate: typeof TurntablePlate }> = [
  { from: "bottom", ground: "surface", Plate: TurntablePlate },
  { from: "left", ground: "blueprint", Plate: SpeakerPlate },
  { from: "right", ground: "ink", Plate: BudsPlate },
];

const FIGURES = [
  { label: "Battery", value: 40, unit: "h" },
  { label: "Sensitivity", value: 104, unit: "dB" },
  { label: "Weight", value: 286, unit: "g" },
] as const;

/** A cubic-bezier drawn as a graph: time to the right, progress upward. */
function CurveGraph({ token, points }: { token: string; points: Readonly<CubicBezier> }) {
  const [x1, y1, x2, y2] = points;
  const path = `M 0 100 C ${x1 * 100} ${100 - y1 * 100}, ${x2 * 100} ${100 - y2 * 100}, 100 0`;
  return (
    <figure className="flex flex-col gap-3">
      <svg viewBox="-4 -4 108 108" className="aspect-square w-full fill-none" aria-hidden="true">
        <rect x="0" y="0" width="100" height="100" className="stroke-line" strokeWidth="0.75" />
        <path d={path} className="stroke-accent-line" strokeWidth="1.5" />
      </svg>
      <figcaption className="type-label">
        <span className="block">{token}</span>
        <span className="block type-figure text-fg-muted">{points.join(", ")}</span>
      </figcaption>
    </figure>
  );
}

function MotionTokens() {
  return (
    <>
      <SpecimenRow label="Durations">
        <dl className="grid w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
          {DURATIONS.map((entry) => (
            <div key={entry.token} className="border-t border-line py-3 sm:mr-gutter">
              <dt className="type-label">{entry.token}</dt>
              <dd className="mt-1 type-label type-figure text-fg-muted">{Math.round(entry.seconds * MS_PER_SECOND)} ms</dd>
              <dd className="mt-1 text-caption text-fg-muted">{entry.use}</dd>
            </div>
          ))}
        </dl>
      </SpecimenRow>
      <SpecimenRow label="Easing">
        <div className="grid w-full grid-cols-2 gap-gutter sm:grid-cols-3 lg:grid-cols-5">
          {CURVES.map((curve) => (
            <CurveGraph key={curve.token} token={curve.token} points={curve.points} />
          ))}
        </div>
      </SpecimenRow>
    </>
  );
}

export function MotionSection() {
  return (
    <Section aria-labelledby="motion-title">
      <Container>
        <SectionHeader
          index={9}
          label="Motion"
          headingId="motion-title"
          title="Things arrive once, lines show the order."
          intro="Content below the fold rises in when it is reached. Content on screen at load never hides, and reduced motion shows everything in place."
        />
        <SpecimenRow label="ImageReveal">
          <Grid className="w-full gap-y-gutter">
            {REVEAL_TILES.map(({ from, ground, Plate }, index) => (
              <ImageReveal
                key={from}
                from={from}
                delay={index * REVEAL_STAGGER_MS * 2}
                className={cn(groundClass(ground), "col-span-4 aspect-[5/4] rounded-xs md:col-span-4 lg:col-span-4")}
              >
                <Plate className="size-full p-6" />
              </ImageReveal>
            ))}
          </Grid>
        </SpecimenRow>
        <SpecimenRow label="Parallax">
          <div className="ground-surface relative aspect-[4/3] w-full overflow-hidden rounded-xs md:aspect-[21/9]">
            <Parallax distance={56} className="absolute inset-0" layerClassName="size-full">
              <svg viewBox="0 0 400 300" className="size-full fill-none stroke-line-strong" aria-hidden="true">
                <circle cx="300" cy="150" r="140" />
                <circle cx="300" cy="150" r="100" />
                <circle cx="300" cy="150" r="60" />
              </svg>
            </Parallax>
            <Parallax distance={-20} className="absolute inset-0" layerClassName="flex size-full items-center justify-center">
              <SpeakerPlate className="h-3/4 text-fg" />
            </Parallax>
          </div>
        </SpecimenRow>
        <SpecimenRow label="CountUp">
          <dl className="flex flex-wrap gap-x-16 gap-y-6">
            {FIGURES.map((figure) => (
              <div key={figure.label}>
                <dt className="type-label text-fg-muted">{figure.label}</dt>
                <dd className="mt-2 flex items-baseline gap-2">
                  <CountUp value={figure.value} className="text-headline" />
                  <span className="text-lead text-fg-muted">{figure.unit}</span>
                </dd>
              </div>
            ))}
          </dl>
        </SpecimenRow>
        <SpecimenRow label="DrawLine · handoff">
          <div className="flex w-full items-center gap-6">
            <DrawLine orientation="horizontal" receiverId="motion-line-receiver" className="flex-1" />
            <SectionLabel index={0} title="Receiver" id="motion-line-receiver" className="shrink-0" />
          </div>
        </SpecimenRow>
        <MotionTokens />
      </Container>
    </Section>
  );
}
