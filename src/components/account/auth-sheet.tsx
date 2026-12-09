import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";

import { CropMarks } from "@/components/product/crop-marks";
import { CutoutImage } from "@/components/product/cutout-image";
import { FigureLabel } from "@/components/product/figure-label";
import { DimensionLine } from "@/components/ui/dimension-line";
import { Container, Grid, Section } from "@/components/ui/layout";
import { SheetRule } from "@/components/ui/sheet-rule";
import { routes } from "@/config/routes";
import { productImagePath, type ProductImageView } from "@/lib/product-images";
import { padFigure } from "@/lib/utils";
import { getProductBySlug } from "@/server/catalog";

/** The piece every sheet of the set draws, from another side on each sheet. */
const FIGURE_PRODUCT = { slug: "sotto-one", colorKey: "graphite", name: "Sotto One", colorName: "Graphite" } as const;

const VIEW_TITLES: Record<ProductImageView, string> = {
  hero: "Front view",
  angle: "Three-quarter view",
  side: "Side view",
  detail: "Detail",
};

export interface AuthNote {
  /** One or two words: "Orders". */
  title: string;
  /** One short sentence. */
  body: string;
}

export interface AuthFigureSpec {
  /** Number of the sheet in the set, from 1: "Fig. 02". */
  index: number;
  view: ProductImageView;
  /** The notes beside the drawing: what the page is for, in three lines. */
  notes: readonly AuthNote[];
}

interface FigureFacts {
  caption: string;
  dimensions: string | null;
}

/** Name, colour and size from the catalogue (a cached read); the figure still draws without them. */
async function readFigureFacts(): Promise<FigureFacts> {
  const fallback = { caption: `${FIGURE_PRODUCT.name}, ${FIGURE_PRODUCT.colorName}`, dimensions: null };
  try {
    const product = await getProductBySlug(FIGURE_PRODUCT.slug);
    if (!product) return fallback;
    const color = product.colors.find((option) => option.colorKey === FIGURE_PRODUCT.colorKey);
    return {
      caption: `${product.name}, ${color?.colorName ?? FIGURE_PRODUCT.colorName}`,
      dimensions: product.dimensions || null,
    };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[account] The figure of the sign-in sheets could not read its product.", error);
    return fallback;
  }
}

/** The figure beside the form: one product on its ground, its size, and the sheet's notes. */
async function AuthFigure({ index, view, notes }: AuthFigureSpec) {
  const facts = await readFigureFacts();
  const isDetail = view === "detail";

  return (
    <figure className="flex flex-col">
      <FigureLabel
        index={index}
        title={VIEW_TITLES[view]}
        aside={<span className="hidden lg:inline">{facts.caption}</span>}
      />
      <div className="relative mt-8 md:mt-9">
        <div className="relative aspect-[4/5] overflow-hidden rounded-xs ground-surface lg:aspect-[5/4]">
          <CutoutImage
            src={productImagePath(FIGURE_PRODUCT.slug, FIGURE_PRODUCT.colorKey, view)}
            alt=""
            sizes="(min-width: 1024px) 38vw, 30vw"
            className={isDetail ? "object-cover" : "p-[9%]"}
          />
        </div>
        <CropMarks className="-inset-3 md:-inset-4" />
      </div>
      {facts.dimensions && !isDetail ? (
        <DimensionLine
          label={facts.dimensions}
          description="Height, width and depth"
          reveal="load"
          delay={400}
          className="mt-7 w-full"
        />
      ) : null}
      <figcaption className="mt-10">
        <ol>
          {notes.map((note, noteIndex) => (
            <li
              key={note.title}
              className="flex flex-col gap-1.5 border-t border-line py-4 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-6"
            >
              <span className="type-label text-fg-muted">
                <span className="type-figure text-fg">{padFigure(noteIndex + 1)}</span>
                <span aria-hidden="true"> — </span>
                {note.title}
              </span>
              <span className="text-small text-fg-muted">{note.body}</span>
            </li>
          ))}
        </ol>
      </figcaption>
    </figure>
  );
}

export interface AuthSheetProps {
  /** The page's name in the trail and the sheet note: "Sign in". */
  sheet: string;
  /** Id of the h1, unique per page: hidden pages stay in the document (Activity). */
  headingId: string;
  title: ReactNode;
  lead: ReactNode;
  figure: AuthFigureSpec;
  /** The form, or what stands in for it. */
  children: ReactNode;
  /** Where else to go from here, under a rule below the form. */
  footer?: ReactNode;
}

/**
 * The sheet the sign-in pages share: the heading, lead and form on the left, and from md a drawing of
 * one product with the sheet's notes on the right. It stays in view beside a long form. Each page of the
 * set draws the piece from another side (front, three-quarter, side, detail). Phones get the form alone.
 */
export function AuthSheet({ sheet, headingId, title, lead, figure, children, footer }: AuthSheetProps) {
  return (
    <Section spacing="none" aria-labelledby={headingId} className="pt-4 pb-section md:pt-6">
      <Container>
        <SheetRule
          items={[{ label: "Home", href: routes.home() }, { label: "Account" }, { label: sheet }]}
          note={`Sheet — ${sheet}`}
          className="mb-10 md:mb-14"
        />
        <Grid className="gap-y-16">
          <div className="col-span-4 md:col-span-5 lg:col-span-6">
            <h1 id={headingId} className="text-display">
              {title}
            </h1>
            <p className="mt-6 max-w-[34ch] text-lead text-fg-muted md:mt-8">{lead}</p>
            <div className="mt-10 max-w-[30rem] md:mt-14">{children}</div>
            {footer ? <div className="mt-12 max-w-[30rem] border-t border-line pt-3">{footer}</div> : null}
          </div>
          <div className="hidden md:col-span-3 md:col-start-6 md:block lg:col-span-5 lg:col-start-8">
            <div className="md:sticky md:top-[calc(var(--spacing-header)+2rem)]">
              <AuthFigure {...figure} />
            </div>
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
