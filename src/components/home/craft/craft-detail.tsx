import Image from "next/image";

import { CountUp } from "@/components/motion/count-up";
import { ImageReveal } from "@/components/motion/image-reveal";
import { Annotation } from "@/components/ui/annotation";
import { Container, Grid, Section } from "@/components/ui/layout";
import { POLICIES } from "@/config/store";
import { productImagePath } from "@/lib/product-images";
import { publicFileExists } from "@/lib/public-files";
import { getBrands, getCategories } from "@/server/catalog";

import { loadSection } from "../home-data";
import { indexNumber } from "../home-format";
import { SectionIntro } from "../section-intro";

const DETAIL_SLUG = "sotto-one";
const DETAIL_COLOR = "graphite";
const HEADING_ID = "home-craft-title";

/** Callouts on the close-up of the right cup, in percent of the square render. */
const CALLOUTS = [
  { label: "Knurled hinge", detail: "Machined", x: 40, y: 27, side: "left" },
  { label: "Aluminium yoke", detail: "Anodised", x: 94, y: 50, side: "left" },
  { label: "Volume dial", detail: "Right cup", x: 65, y: 85, side: "right" },
] as const;

interface Figure {
  value: number;
  suffix?: string;
  label: string;
}

async function loadFigures(): Promise<Figure[]> {
  const [categories, brands] = await Promise.all([
    loadSection("detail", getCategories, []),
    loadSection("detail", getBrands, []),
  ]);
  const productCount = categories
    .filter((category) => category.parentSlug === null)
    .reduce((sum, category) => sum + category.productCount, 0);
  const makerCount = brands.filter((brand) => brand.productCount > 0).length;

  const figures: Figure[] = [
    { value: productCount, label: "Products, each measured" },
    { value: makerCount, label: "Independent makers" },
    { value: POLICIES.returnWindowDays, suffix: " days", label: "To send anything back" },
    { value: POLICIES.warrantyYears, suffix: " years", label: "Warranty on every product" },
  ];
  // Without the catalogue the first two read 0: leave them out rather than print them.
  return figures.filter((figure) => figure.value > 0);
}

/** The close-up on a stone plate, with its callouts drawn on from md up. */
function DetailPlate({ src, index }: { src: string; index: number }) {
  return (
    <figure className="col-span-4 md:col-span-8 lg:col-span-7 lg:col-start-6 lg:row-start-1">
      <div className="@container relative aspect-square overflow-hidden ground-stone">
        <ImageReveal from="bottom" className="absolute inset-0">
          <Image
            src={src}
            alt="The right cup of the Sotto One in Graphite, close up"
            fill
            sizes="(min-width: 1536px) 860px, (min-width: 1024px) 58vw, 100vw"
            quality={90}
            className="object-contain"
          />
        </ImageReveal>
        <div className="absolute inset-0 hidden md:block">
          {CALLOUTS.map((callout, index) => (
            <Annotation
              key={callout.label}
              label={callout.label}
              detail={callout.detail}
              x={callout.x}
              y={callout.y}
              side={callout.side}
              delay={400 + index * 250}
              leaderClassName="w-[8cqw]"
              isLabelBoxed
            />
          ))}
        </div>
      </div>
      <figcaption className="mt-4 flex items-center gap-3 type-label text-fg-muted">
        <span className="type-figure text-fg">Fig. {indexNumber(index)}</span>
        <span aria-hidden="true" className="h-px w-6 bg-current" />
        Sotto One, right cup, Graphite
      </figcaption>
    </figure>
  );
}

/**
 * Detail. A close-up of the Sotto One's right cup on a stone plate, beside the studio's
 * promise as four figures that count up when they come into view.
 */
export async function CraftDetail({ index }: { index: number }) {
  const src = productImagePath(DETAIL_SLUG, DETAIL_COLOR, "detail");
  const hasPicture = publicFileExists(src);
  const figures = await loadFigures();

  return (
    <Section ground="surface" aria-labelledby={HEADING_ID}>
      <Container>
        <SectionIntro
          index={index}
          label="Detail"
          headingId={HEADING_ID}
          title="Measured first, then lived with."
          intro="Every product is measured in our listening room before it is listed, then lives on our desks for a month. What stays is what you see here."
        />
        <Grid className="mt-14 gap-y-14 md:mt-20 lg:items-end">
          {hasPicture ? <DetailPlate src={src} index={index} /> : null}
          <dl className="col-span-4 grid grid-cols-2 gap-x-gutter gap-y-10 md:col-span-8 md:grid-cols-4 lg:col-span-4 lg:col-start-1 lg:row-start-1 lg:grid-cols-1">
            {figures.map((figure) => (
              <div key={figure.label} className="flex flex-col-reverse gap-2 border-t border-line pt-4">
                <dt className="type-label text-fg-muted">{figure.label}</dt>
                <dd className="text-headline">
                  <CountUp value={figure.value} suffix={figure.suffix} />
                </dd>
              </div>
            ))}
          </dl>
        </Grid>
      </Container>
    </Section>
  );
}
