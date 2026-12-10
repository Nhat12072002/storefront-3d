import { ArrowRight } from "lucide-react";

import { RatingStars } from "@/components/commerce";
import { SplitReveal } from "@/components/motion/split-reveal";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { Price } from "@/components/ui/price";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { productImageAlt, productImagePath } from "@/lib/product-images";
import { publicFileExists } from "@/lib/public-files";
import { getProductBySlug } from "@/server/catalog";
import type { ProductDetailDTO } from "@/types/catalog";

import { loadSection } from "../home-data";
import { HeroProduct, type HeroColorway } from "./hero-product";

const HERO_PRODUCT_SLUG = "sotto-one";
const PREFERRED_COLOR_KEY = "graphite";
const HEADING_ID = "home-hero-title";

/** Spec rows shown under the hero, in this order, when the product lists them. */
const FACT_LABELS = ["Driver", "Battery life", "Bluetooth", "Noise cancelling"] as const;

function toColorways(product: ProductDetailDTO): HeroColorway[] {
  return product.colors
    .map((color) => ({
      key: color.colorKey,
      name: color.colorName,
      hex: color.colorHex,
      src: productImagePath(product.slug, color.colorKey, "hero"),
      alt: productImageAlt(product.name, color.colorName, "hero"),
    }))
    .filter((colorway) => publicFileExists(colorway.src));
}

/** The first clause of a spec value ("38 hours with noise cancelling, 50 hours without" → first part). */
function shortValue(value: string): string {
  return value.split(/[,;]/)[0]?.trim() ?? value;
}

function HeroFacts({ product }: { product: ProductDetailDTO }) {
  const facts = FACT_LABELS.map((label) => product.specs.find((spec) => spec.label === label)).filter(
    (spec) => spec !== undefined,
  );
  if (facts.length === 0) return null;
  return (
    <dl className="grid grid-cols-2 border-t border-line md:grid-cols-4">
      {facts.map((spec, index) => (
        <div key={spec.label} className={index > 0 ? "flex flex-col gap-1.5 py-5 md:border-l md:border-line md:pl-5" : "flex flex-col gap-1.5 py-5"}>
          <dt className="type-label text-fg-muted">{spec.label}</dt>
          <dd className="text-small">{shortValue(spec.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * 00 — The flagship. A very large light headline set against the Sotto One, with blueprint callouts
 * drawn onto the product, its measured size, a colourway switcher, and the first facts of its spec
 * sheet along the foot of the hero. The product paints as a still; capable devices then turn it
 * into a live 3D view of the same pose (see HeroFigure).
 */
export async function HomeHero() {
  const product = await loadSection("hero", () => getProductBySlug(HERO_PRODUCT_SLUG), null);
  const colorways = product ? toColorways(product) : [];
  if (!product || colorways.length === 0) return null;
  const initialKey = colorways.some((colorway) => colorway.key === PREFERRED_COLOR_KEY)
    ? PREFERRED_COLOR_KEY
    : (colorways[0]?.key ?? PREFERRED_COLOR_KEY);

  // The live canvas reaches past the product's square; clipping sideways keeps it off the page edge.
  return (
    <section aria-labelledby={HEADING_ID} className="ground-stone relative overflow-x-clip">
      <div className="mx-auto grid w-full max-w-page grid-cols-4 gap-x-gutter px-margin pt-8 md:grid-cols-8 lg:grid-cols-12 lg:pt-6">
        <div className="relative z-raised col-span-4 flex flex-col md:col-span-8 lg:col-span-6 lg:col-start-1 lg:row-start-1 lg:pt-10">
          <p className="flex items-center gap-3 type-label text-accent">
            <span>{product.brand.name}</span>
            <span aria-hidden="true" className="h-px w-8 bg-accent-line" />
            <span>{product.name}</span>
          </p>
          <SplitReveal as="h1" id={HEADING_ID} className="mt-6 text-display-xl">
            {STORE.tagline}
          </SplitReveal>
          <p className="mt-6 max-w-[34ch] text-lead text-fg-muted animate-rise [animation-delay:500ms]">{product.tagline}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4 animate-rise [animation-delay:650ms]">
            <ButtonLink href={routes.product(product.slug)} size="lg" isMagnetic iconEnd={<ArrowRight {...ICON_PROPS} className="size-4" />}>
              Shop {product.name}
            </ButtonLink>
            <TextLink href={routes.shop()} variant="standalone">
              See the whole range
            </TextLink>
          </div>
          <div className="mt-10 flex items-center gap-5 animate-fade [animation-delay:800ms]">
            <Price amount={product.price} compareAt={product.compareAtPrice} size="lg" />
            <span aria-hidden="true" className="h-4 w-px bg-line-strong" />
            <RatingStars value={product.ratingAverage} count={product.ratingCount} />
          </div>
        </div>
        {/* The picture overlaps the headline's last column from xl. Below it the column is too
            narrow to share: the size line and the colourways under the picture would run into the
            links, sooner with a wider face from the appearance. */}
        <div className="col-span-4 mt-10 md:col-span-6 md:col-start-2 lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:mt-0 xl:col-span-7 xl:col-start-6">
          <HeroProduct colorways={colorways} initialKey={initialKey} dimensions={product.dimensions} model={product.model3d} />
        </div>
        <div className="col-span-4 mt-12 md:col-span-8 lg:col-span-12">
          <HeroFacts product={product} />
        </div>
      </div>
    </section>
  );
}
