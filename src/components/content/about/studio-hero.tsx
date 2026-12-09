import Link from "next/link";

import { DrawLine } from "@/components/motion/draw-line";
import { ImageReveal } from "@/components/motion/image-reveal";
import { LineReveal } from "@/components/motion/line-reveal";
import { CropMarks } from "@/components/product/crop-marks";
import { CutoutImage } from "@/components/product/cutout-image";
import { FigureLabel } from "@/components/product/figure-label";
import { Container, Grid, Section } from "@/components/ui/layout";
import { SheetRule } from "@/components/ui/sheet-rule";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { STUDIO_HERO } from "@/content/studio";
import { cn, padFigure } from "@/lib/utils";

import type { PlatePiece } from "./about-data";

export const STUDIO_HEADING_ID = "studio-title";

/** Columns of the plate, and of its legend from md, by how many pieces stand on it. */
const PLATE_COLUMNS: Record<number, { plate: string; legend: string }> = {
  1: { plate: "grid-cols-1", legend: "md:grid-cols-1" },
  2: { plate: "grid-cols-2", legend: "md:grid-cols-2" },
  3: { plate: "grid-cols-3", legend: "md:grid-cols-3" },
  4: { plate: "grid-cols-4", legend: "md:grid-cols-4" },
  5: { plate: "grid-cols-5", legend: "md:grid-cols-5" },
};

/**
 * Fig. 01: one piece per maker standing on one blueprint baseline, numbered underneath, with a
 * legend that names the piece, its maker and the city it comes from. The legend carries the links;
 * the cut-outs are decorative beside it.
 */
function StudioPlate({ pieces }: { pieces: readonly PlatePiece[] }) {
  const columns = PLATE_COLUMNS[pieces.length] ?? PLATE_COLUMNS[5];

  return (
    <figure className="mt-16 md:mt-24">
      <FigureLabel
        index={1}
        title="One piece per maker"
        aside={<span className="type-figure">{padFigure(pieces.length)} makers</span>}
      />
      <div className="relative mt-8 md:mt-10">
        <ImageReveal from="bottom">
          <div className="ground-surface px-[4%] pt-[9%] pb-[3%] md:pt-[6%]">
            <div className={cn("relative grid items-end gap-x-[3%]", columns.plate)}>
              {pieces.map((piece) => (
                <div key={piece.slug} className="relative aspect-square">
                  <CutoutImage src={piece.src} alt="" sizes="(min-width: 1536px) 260px, 18vw" />
                </div>
              ))}
              {/* The renders leave 8% of their square under the product: the line sits where they stand. */}
              <DrawLine orientation="horizontal" className="absolute inset-x-0 bottom-[8%]" />
            </div>
            {/* The legend below names each number; read here, the row is only "01 02 03 04 05". */}
            <div aria-hidden="true" className={cn("mt-3 grid gap-x-[3%] md:mt-5", columns.plate)}>
              {pieces.map((piece, index) => (
                <span key={piece.slug} className="text-center type-figure text-label text-fg-muted">
                  {padFigure(index + 1)}
                </span>
              ))}
            </div>
          </div>
        </ImageReveal>
        <CropMarks className="-inset-3 md:-inset-4" />
      </div>
      <figcaption className="mt-10">
        <ol className={cn("grid border-t border-line md:gap-x-[3%]", columns.legend)}>
          {pieces.map((piece, index) => (
            <li key={piece.slug} className="border-b border-line md:border-b-0">
              <Link
                href={routes.product(piece.slug)}
                className="group/piece flex min-h-11 items-baseline gap-4 py-3 md:flex-col md:gap-1 md:py-4"
              >
                <span className="type-figure text-label text-accent">{padFigure(index + 1)}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-small font-medium underline decoration-transparent decoration-1 underline-offset-4 transition-[text-decoration-color] duration-base group-hover/piece:decoration-current">
                    {piece.name}
                    <span className="text-fg-muted">, {piece.colorName}</span>
                  </span>
                  <span className="type-label text-fg-muted">
                    {piece.maker}
                    {piece.origin ? ` — ${piece.origin}` : null}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </figcaption>
    </figure>
  );
}

/**
 * The opening of the studio page: the trail, the display line, the lead beside its lower edge, and
 * the plate of one piece from each maker. The headline rises line by line on load.
 */
export function StudioHero({ plate }: { plate: readonly PlatePiece[] }) {
  return (
    <Section spacing="none" aria-labelledby={STUDIO_HEADING_ID} className="pt-4 pb-section md:pt-6">
      <Container>
        <SheetRule
          items={[{ label: "Home", href: routes.home() }, { label: "Studio" }]}
          note="Sheet — Studio"
          className="mb-10 md:mb-14"
        />
        <Grid className="gap-y-8 lg:items-end">
          <p className="col-span-4 flex items-center gap-3 type-label text-fg-muted md:col-span-8 lg:col-span-12">
            <span className="text-fg">{STORE.legalName}</span>
            <span aria-hidden="true" className="h-px w-6 bg-current" />
            <span>
              {STORE.studio.district}, {STORE.studio.city}
            </span>
          </p>
          <LineReveal
            id={STUDIO_HEADING_ID}
            lines={[...STUDIO_HERO.lines]}
            className="col-span-4 text-display-xl md:col-span-8 lg:col-span-7"
          />
          <p className="col-span-4 max-w-[42ch] text-lead text-fg-muted md:col-span-6 lg:col-span-5 lg:col-start-8 lg:pb-[0.6em]">
            {STUDIO_HERO.lead}
          </p>
        </Grid>
        {plate.length > 0 ? <StudioPlate pieces={plate} /> : null}
      </Container>
    </Section>
  );
}
