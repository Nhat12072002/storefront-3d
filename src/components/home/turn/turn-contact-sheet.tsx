import { CutoutImage } from "@/components/product/cutout-image";
import { cn, padFigure } from "@/lib/utils";

import type { TurnChapter, TurnStill } from "./turn-types";

interface TurnContactSheetProps {
  stills: TurnStill[];
  /** The chapter each still belongs to, by the angle of its stop. */
  chapterFor: (theta: number) => { index: number; chapter: TurnChapter } | null;
  colorName: string;
  className?: string;
}

/** Three-digit angle, as the readout and the dial print it. */
function angleLabel(theta: number): string {
  return `${String(theta).padStart(3, "0")}°`;
}

/**
 * The resting form of the turn (reduced motion, no scripting, short screens): the rendered views
 * of the turn laid out as a contact sheet, each under its label row, as a drawing set numbers its
 * views ("01 — Platter · 000° · Walnut"). The label comes first, never as a caption under the
 * picture. One view fills the column; more share a two-column sheet.
 */
export function TurnContactSheet({ stills, chapterFor, colorName, className }: TurnContactSheetProps) {
  const isSheet = stills.length > 1;
  // A single view stays in sight beside the long list of chapters; a sheet is too tall to.
  const layout = isSheet ? "sm:grid-cols-2" : "lg:sticky lg:top-[calc(var(--spacing-header)+2rem)]";

  return (
    <ol className={cn("grid-cols-1 gap-x-gutter gap-y-10", layout, className)}>
      {stills.map((still) => {
        const owner = chapterFor(still.theta);
        return (
          <li key={still.theta}>
            <figure className="flex flex-col gap-4">
              <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line pb-3 type-label text-fg-muted">
                {owner ? (
                  <>
                    <span className="type-figure text-fg">{padFigure(owner.index + 1)}</span>
                    <span aria-hidden="true" className="h-px w-6 bg-current" />
                    <span className="text-fg">{owner.chapter.label}</span>
                    <span aria-hidden="true">·</span>
                  </>
                ) : null}
                <span>{angleLabel(still.theta)}</span>
                <span aria-hidden="true">·</span>
                <span>{colorName}</span>
              </figcaption>
              <div className={cn("relative aspect-square w-full", !isSheet && "mx-auto max-w-[36rem]")}>
                <CutoutImage
                  src={still.src}
                  alt={still.alt}
                  sizes={isSheet ? "(min-width: 1024px) 28vw, (min-width: 640px) 50vw, 100vw" : "(min-width: 1024px) 50vw, 100vw"}
                />
              </div>
            </figure>
          </li>
        );
      })}
    </ol>
  );
}
