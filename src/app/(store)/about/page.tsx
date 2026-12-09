import { loadStudioData } from "@/components/content/about/about-data";
import { StudioFigures } from "@/components/content/about/studio-figures";
import { StudioHero } from "@/components/content/about/studio-hero";
import { StudioMakers } from "@/components/content/about/studio-makers";
import { StudioNext } from "@/components/content/about/studio-next";
import { StudioPrinciples } from "@/components/content/about/studio-principles";
import { StudioProcess } from "@/components/content/about/studio-process";
import { StudioRoom } from "@/components/content/about/studio-room";
import { studioPageJsonLd } from "@/components/content/about/studio-structured-data";
import { contentMetadata } from "@/components/content/content-metadata";
import { JsonLd } from "@/components/content/json-ld";
import { PageTransition } from "@/components/motion/page-transition";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { PRODUCT_SOCIAL_IMAGE_SIZE, productSocialImagePath } from "@/lib/product-images";

export const metadata = contentMetadata({
  title: "About the studio",
  description: `${STORE.name} is a small studio in ${STORE.studio.city} that listens to, measures and lives with every piece before it reaches the shop. How we choose, and the makers we buy from.`,
  path: routes.about(),
  image: { url: productSocialImagePath("sotto-one"), ...PRODUCT_SOCIAL_IMAGE_SIZE, alt: "Sotto One headphones in Graphite" },
});

/** Section numbers in reading order, skipping the sections the catalogue has nothing for. */
function sectionNumbers({ hasFigures, hasMakers }: { hasFigures: boolean; hasMakers: boolean }) {
  let next = 0;
  const take = (isShown: boolean) => (isShown ? (next += 1) : 0);
  return {
    principles: take(true),
    figures: take(hasFigures),
    process: take(true),
    makers: take(hasMakers),
    room: take(true),
  };
}

/**
 * The studio page: who chooses the pieces and how, in numbered sections. The plate, the figures and
 * the makers come from the catalogue's cached reads, so the page is prerendered and follows the range.
 */
export default async function AboutPage() {
  const { plate, figures, makers } = await loadStudioData();
  const numbers = sectionNumbers({ hasFigures: figures.length > 0, hasMakers: makers.length > 0 });

  return (
    <PageTransition>
      <JsonLd data={studioPageJsonLd()} />
      <StudioHero plate={plate} />
      <StudioPrinciples index={numbers.principles} />
      {numbers.figures ? <StudioFigures index={numbers.figures} figures={figures} /> : null}
      <StudioProcess index={numbers.process} />
      {numbers.makers ? <StudioMakers index={numbers.makers} makers={makers} /> : null}
      <StudioRoom index={numbers.room} />
      <StudioNext />
    </PageTransition>
  );
}
