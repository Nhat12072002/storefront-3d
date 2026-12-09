import Link from "next/link";

import { ImageReveal } from "@/components/motion/image-reveal";
import { REVEAL_STAGGER_MS, Reveal } from "@/components/motion/reveal";
import { SplitReveal } from "@/components/motion/split-reveal";
import { Container, Grid, Section } from "@/components/ui/layout";
import { Price } from "@/components/ui/price";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import type { ProductCardDTO } from "@/types/catalog";

import { EditorialPicture } from "../editorial-picture";
import { indexNumber, productCountLabel } from "../home-format";
import type { CollectionWithPicture } from "./featured-collections";

interface CollectionInkBandProps {
  entry: CollectionWithPicture;
  position: number;
  /** The products standing in the picture, in the picture's order. */
  products: ProductCardDTO[];
}

/** The legend under the figure: what stands in the picture, each a link to its page. */
function PictureLegend({ products }: { products: ProductCardDTO[] }) {
  if (products.length === 0) return null;
  return (
    <div className="col-span-4 md:col-span-8 lg:col-span-8 lg:col-start-5">
      <h4 className="type-label text-fg-muted">In the picture</h4>
      <ol className="mt-4 grid border-t border-line md:grid-cols-3">
        {products.map((product, index) => (
          <Reveal as="li" key={product.id} delay={index * REVEAL_STAGGER_MS} className="border-b border-line md:border-b-0">
            <Link
              href={routes.product(product.slug)}
              className="group/item flex min-h-11 flex-col gap-1 py-4 transition-colors duration-base md:pr-6"
            >
              <span className="type-label type-figure text-accent">{indexNumber(index + 1)}</span>
              <span className="mt-2 text-body font-medium underline decoration-transparent decoration-1 underline-offset-4 transition-[text-decoration-color] duration-base group-hover/item:decoration-current">
                {product.name}
              </span>
              <span className="text-small text-fg-muted">{product.category.name}</span>
              <Price
                amount={product.price}
                compareAt={product.compareAtPrice}
                prefix={product.hasPriceRange ? "From" : undefined}
                size="sm"
                className="mt-1"
              />
            </Link>
          </Reveal>
        ))}
      </ol>
    </div>
  );
}

/**
 * The page's one ink band: a collection whose cover was lit on the dark ground. The heading block
 * sits beside the picture's lower edge; the products in the picture are listed under it.
 */
export function CollectionInkBand({ entry, position, products }: CollectionInkBandProps) {
  const { collection, picture } = entry;
  const headingId = `home-collection-${collection.slug}`;

  return (
    <Section as="div" ground="ink" aria-labelledby={headingId}>
      <Container>
        <Grid className="gap-y-10 lg:gap-y-16">
          <div className="col-span-4 md:col-span-8 lg:col-span-4 lg:self-end">
            <p className="flex items-center gap-3 type-label text-fg-muted">
              <span className="type-figure text-fg">{indexNumber(position)}</span>
              <span aria-hidden="true" className="h-px w-6 bg-current" />
              <span className="type-figure">{productCountLabel(collection.productCount)}</span>
            </p>
            <SplitReveal as="h3" id={headingId} className="mt-6 text-headline">
              {collection.name}
            </SplitReveal>
            <p className="mt-6 max-w-[38ch] text-body text-fg-muted">{collection.description}</p>
            <TextLink href={routes.collection(collection.slug)} variant="standalone" className="mt-6">
              Shop {collection.name}
            </TextLink>
          </div>
          <ImageReveal from="bottom" className="col-span-4 md:col-span-8 lg:col-span-8">
            <EditorialPicture
              id={picture.id}
              sizes="(min-width: 1536px) 1000px, (min-width: 1024px) 66vw, 100vw"
            />
          </ImageReveal>
          <PictureLegend products={products} />
        </Grid>
      </Container>
    </Section>
  );
}
