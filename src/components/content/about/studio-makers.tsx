import { SectionIntro } from "@/components/home/section-intro";
import { Reveal } from "@/components/motion/reveal";
import { CutoutImage } from "@/components/product/cutout-image";
import { Container, Grid, Section } from "@/components/ui/layout";
import { TextLink } from "@/components/ui/text-link";
import { STUDIO_MAKERS_INTRO } from "@/content/studio";
import { padFigure } from "@/lib/utils";

import type { StudioMaker } from "./about-data";

const HEADING_ID = "studio-makers-title";
/** Anchor of the section: the questions page links here (`/about#makers`). */
export const STUDIO_MAKERS_ID = "makers";

function pieceCount(count: number): string {
  return `${padFigure(count)} ${count === 1 ? "piece" : "pieces"}`;
}

/** One maker as a row of the register: their piece, name and city, what they make, the way to their pieces. */
function MakerRow({ maker, position }: { maker: StudioMaker; position: number }) {
  return (
    <Reveal as="li" className="border-b border-line">
      <Grid className="gap-y-5 py-8 md:py-10 lg:items-start">
        <div className="relative col-span-1 aspect-square rounded-xs ground-surface md:col-span-2 lg:col-span-2">
          {maker.piece ? (
            <CutoutImage src={maker.piece.src} alt="" sizes="(min-width: 1024px) 12vw, (min-width: 768px) 20vw, 22vw" className="p-[8%]" />
          ) : null}
        </div>
        <div className="col-span-3 flex flex-col gap-2 md:col-span-6 lg:col-span-3">
          <span className="type-figure text-label text-accent">{padFigure(position)}</span>
          <h3 className="text-title">{maker.name}</h3>
          {maker.origin ? <p className="type-label text-fg-muted">{maker.origin}</p> : null}
        </div>
        <p className="col-span-4 max-w-[52ch] text-body text-fg-muted md:col-span-6 md:col-start-3 lg:col-span-4 lg:col-start-6">
          {maker.description}
        </p>
        <div className="col-span-4 flex items-center justify-between gap-6 md:col-span-6 md:col-start-3 lg:col-span-3 lg:col-start-10 lg:flex-col lg:items-end lg:justify-start lg:gap-2">
          <span className="type-label text-fg-muted">{pieceCount(maker.productCount)}</span>
          <TextLink href={maker.href} variant="standalone">
            Shop {maker.name}
          </TextLink>
        </div>
      </Grid>
    </Reveal>
  );
}

/**
 * The makers, named: each with a piece of theirs, the city they work in, what they make and the
 * shop filtered to their pieces. The questions page links to this section.
 */
export function StudioMakers({ index, makers }: { index: number; makers: readonly StudioMaker[] }) {
  return (
    <Section id={STUDIO_MAKERS_ID} aria-labelledby={HEADING_ID} className="scroll-mt-8">
      <Container>
        <SectionIntro
          index={index}
          label="Makers"
          headingId={HEADING_ID}
          title="The makers, by name."
          intro={STUDIO_MAKERS_INTRO.intro}
        />
        <ol className="mt-14 border-t border-line md:mt-20">
          {makers.map((maker, position) => (
            <MakerRow key={maker.slug} maker={maker} position={position + 1} />
          ))}
        </ol>
      </Container>
    </Section>
  );
}
