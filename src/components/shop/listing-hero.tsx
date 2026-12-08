import Image from "next/image";

import { LineReveal } from "@/components/motion/line-reveal";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/ui/breadcrumbs";
import { Container, Grid, Section } from "@/components/ui/layout";
import { SpecList } from "@/components/ui/spec-list";
import { editorialImage, type EditorialGround, type EditorialImageId } from "@/config/editorial-images";
import { publicFileExists } from "@/lib/public-files";
import { cn, cssVars } from "@/lib/utils";

import { CropMarks } from "./crop-marks";
import { EditorialPicture } from "./editorial-picture";
import { pictureStandIn } from "./listing-pictures";

export interface ListingFact {
  term: string;
  value: string;
}

export interface ListingHeroProps {
  /** Id of the h1, for the main landmark's aria-labelledby. */
  headingId: string;
  breadcrumbs: readonly BreadcrumbItem[];
  /** Right end of the top rule: where this sheet sits ("Category 02 / 05"). */
  meta: string;
  /** Display title, one entry per line. */
  titleLines: readonly string[];
  description: string;
  facts: readonly ListingFact[];
  /** The listing's editorial cover, when it has one. */
  pictureId: EditorialImageId | null;
  /**
   * A product render (a cut-out under public/) shown on a surface plate while the cover is not
   * rendered. With neither, the hero is set as text only.
   */
  standIn?: string | null;
  /** portrait: category covers (4:5). landscape: collection covers and the shop line-up (3:2). */
  orientation: "portrait" | "landscape";
}

/** Milliseconds: the copy follows the headline, the picture settles last. */
const LEAD_DELAY_MS = 380;
const FACTS_DELAY_MS = 520;
const PICTURE_DELAY_MS = 200;

const LAYOUT = {
  portrait: {
    text: "lg:col-span-7",
    facts: "lg:col-span-6",
    picture: "col-span-3 col-start-2 md:col-span-5 md:col-start-4 lg:col-span-4 lg:col-start-9 aspect-[4/5]",
    sizes: "(min-width: 1536px) 30rem, (min-width: 1024px) 32vw, (min-width: 768px) 60vw, 75vw",
  },
  landscape: {
    text: "lg:col-span-5",
    facts: "lg:col-span-5",
    picture: "col-span-4 md:col-span-8 lg:col-span-7 lg:col-start-6 aspect-[3/2]",
    sizes: "(min-width: 1536px) 52rem, (min-width: 1024px) 56vw, 92vw",
  },
} as const;

type HeroPicture =
  | { kind: "editorial"; src: string; alt: string; ground: EditorialGround }
  | { kind: "cutout"; src: string };

/** The cover if its file exists, else a cut-out of a product in its scene, else the stand-in given. */
function resolvePicture(pictureId: EditorialImageId | null, standIn: string | null): HeroPicture | null {
  if (pictureId) {
    const picture = editorialImage(pictureId);
    if (publicFileExists(picture.src)) {
      return { kind: "editorial", src: picture.src, alt: picture.alt, ground: picture.scene.ground };
    }
    const sceneCutout = pictureStandIn(picture)?.src;
    if (sceneCutout && publicFileExists(sceneCutout)) return { kind: "cutout", src: sceneCutout };
  }
  return standIn && publicFileExists(standIn) ? { kind: "cutout", src: standIn } : null;
}

/**
 * The opening of a listing: a sheet header rule (breadcrumbs, sheet number), the title in light
 * display type, a short description, the facts of the range as a spec table, and the cover picture
 * framed by crop marks on the picture's own ground. The section takes that ground, so the picture
 * has no visible edge.
 */
export function ListingHero({
  headingId,
  breadcrumbs,
  meta,
  titleLines,
  description,
  facts,
  pictureId,
  standIn = null,
  orientation,
}: ListingHeroProps) {
  const picture = resolvePicture(pictureId, standIn);
  const layout = LAYOUT[orientation];
  const ground = picture?.kind === "editorial" ? picture.ground : "stone";

  return (
    <Section ground={ground} spacing="none" aria-labelledby={headingId} className="overflow-x-clip pt-4 pb-section-sm md:pt-6">
      <Container>
        <div className="flex min-h-11 items-center justify-between gap-6 border-b border-line">
          <Breadcrumbs items={breadcrumbs} />
          <p className="type-label type-figure hidden shrink-0 text-fg-muted sm:block">{meta}</p>
        </div>
        <Grid className="mt-8 gap-y-10 md:mt-12 lg:mt-14 lg:grid-rows-[auto_1fr]">
          <div className={cn("col-span-4 md:col-span-8", picture ? layout.text : "lg:col-span-8")}>
            <LineReveal as="h1" id={headingId} lines={[...titleLines]} className="text-display" />
            <p
              className="mt-6 max-w-[44ch] animate-rise text-lead text-fg-muted md:mt-8"
              style={{ animationDelay: `${LEAD_DELAY_MS}ms` }}
            >
              {description}
            </p>
          </div>
          {picture ? (
            <div
              className={cn("relative animate-fade lg:row-span-2 lg:row-start-1 lg:self-start", layout.picture)}
              style={cssVars({ "--reveal-delay": `${PICTURE_DELAY_MS}ms` })}
            >
              {picture.kind === "editorial" ? (
                <EditorialPicture picture={{ src: picture.src, alt: picture.alt }} sizes={layout.sizes} preload />
              ) : (
                <div className="absolute inset-0 ground-surface">
                  <Image src={picture.src} alt="" fill sizes={layout.sizes} preload className="object-contain p-[9%]" />
                </div>
              )}
              <CropMarks className="-inset-3 md:-inset-4" />
            </div>
          ) : null}
          <div
            className={cn(
              "col-span-4 animate-rise self-end md:col-span-6 lg:row-start-2",
              picture ? layout.facts : "lg:col-span-8",
            )}
            style={{ animationDelay: `${FACTS_DELAY_MS}ms` }}
          >
            <SpecList items={facts.map((fact) => ({ term: fact.term, value: fact.value }))} />
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
