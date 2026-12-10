import Image from "next/image";
import Link from "next/link";

import { ImageReveal } from "@/components/motion/image-reveal";
import { Reveal } from "@/components/motion/reveal";
import { Grid } from "@/components/ui/layout";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

import { indexNumber, productCountLabel } from "../home-format";
import { BROKEN_IMAGE_COVER, GROUND_BACKGROUND, aspectRatio } from "../home-images";
import type { CollectionWithPicture } from "./featured-collections";

/** Milliseconds the text waits for the picture's wipe to get under way. */
const TEXT_DELAY_MS = 240;

interface CollectionFeatureProps {
  entry: CollectionWithPicture;
  /** 1-based position among the collections; odd rows put the picture left, even rows right. */
  position: number;
}

/** The cover: a link (hidden from the tab order, the text link below is the real one) on its own ground. */
function Cover({ entry, isLeft }: { entry: CollectionWithPicture; isLeft: boolean }) {
  const { collection, picture } = entry;
  const ground = picture.scene.ground;
  return (
    <ImageReveal
      from={isLeft ? "left" : "right"}
      className={cn("col-span-4 md:col-span-8", isLeft ? "lg:col-span-8" : "lg:col-span-8 lg:col-start-5 lg:row-start-1")}
    >
      <Link
        href={routes.collection(collection.slug)}
        tabIndex={-1}
        aria-hidden="true"
        className={cn("group/cover relative block overflow-hidden", GROUND_BACKGROUND[ground])}
        style={{ aspectRatio: aspectRatio(picture) }}
      >
        <Image
          src={picture.src}
          alt=""
          fill
          sizes="(min-width: 1536px) 1000px, (min-width: 1024px) 66vw, 100vw"
          className={cn(
            "object-cover transition-transform duration-draw ease-out group-hover/cover:scale-[1.025]",
            BROKEN_IMAGE_COVER[ground],
          )}
        />
      </Link>
    </ImageReveal>
  );
}

/**
 * One featured collection: a large cover on its own ground and a short text block beside it, the
 * two alternating sides from row to row so the column of text zigzags down the page.
 */
export function CollectionFeature({ entry, position }: CollectionFeatureProps) {
  const { collection } = entry;
  const isLeft = position % 2 === 1;

  return (
    <Grid className="items-end gap-y-8">
      <Cover entry={entry} isLeft={isLeft} />
      <Reveal
        delay={TEXT_DELAY_MS}
        className={cn(
          "col-span-4 md:col-span-6 lg:col-span-3 lg:row-start-1",
          isLeft ? "lg:col-start-10" : "lg:col-start-1",
        )}
      >
        <p className="flex items-center gap-3 type-label text-fg-muted">
          <span className="type-figure text-fg">{indexNumber(position)}</span>
          <span aria-hidden="true" className="h-px w-6 bg-current" />
          <span className="type-figure">{productCountLabel(collection.productCount)}</span>
        </p>
        <h3 className="mt-5 text-title">{collection.name}</h3>
        <p className="mt-4 max-w-[36ch] text-small text-fg-muted">{collection.description}</p>
        <TextLink href={routes.collection(collection.slug)} variant="standalone" className="mt-5">
          Shop {collection.name}
        </TextLink>
      </Reveal>
    </Grid>
  );
}
