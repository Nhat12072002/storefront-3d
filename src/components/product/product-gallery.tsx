"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";

import { DimensionLine } from "@/components/ui/dimension-line";
import { ICON_PROPS } from "@/components/ui/icon";
import type { ProductImageView } from "@/lib/product-images";
import { cn, padFigure } from "@/lib/utils";
import type { ProductDetailDTO, VariantDTO } from "@/types/catalog";

import { CropMarks } from "./crop-marks";
import { CutoutImage } from "./cutout-image";
import { FigureLabel } from "./figure-label";
import { gallerySlides, indexOfView } from "./lib/gallery";

const STAGE_SIZES = "(min-width: 1536px) 860px, (min-width: 1024px) 56vw, 100vw";
const THUMB_SIZES = "(min-width: 1024px) 10vw, 22vw";

const STEP_CLASSES =
  "absolute top-1/2 z-raised inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-stone/80 text-fg backdrop-blur-sm transition-[opacity,background-color] duration-fast hover:bg-stone focus-visible:opacity-100 md:opacity-0 md:group-hover/stage:opacity-100";

interface ProductGalleryProps {
  product: ProductDetailDTO;
  variant: VariantDTO;
}

/** Which picture is on the stage: by view, so changing colour keeps the same angle. */
interface Selection {
  view: ProductImageView | null;
  index: number;
}

/**
 * The product on its stage: the chosen colour's renders on a surface plate inside crop marks, one
 * at a time with a cross-fade, the view named in the figure label above and the overall size
 * drawn as a dimension line below. Thumbnails and the arrows step through the views.
 */
export function ProductGallery({ product, variant }: ProductGalleryProps) {
  const slides = gallerySlides(product, variant.colorKey);
  const [selection, setSelection] = useState<Selection>({ view: slides[0]?.view ?? null, index: 0 });
  const activeIndex = selection.view ? indexOfView(slides, selection.view) : Math.min(selection.index, slides.length - 1);
  const active = slides[activeIndex];

  const show = (index: number) => {
    const wrapped = (index + slides.length) % slides.length;
    setSelection({ view: slides[wrapped]?.view ?? null, index: wrapped });
  };

  if (!active) return null;

  return (
    <figure className="flex flex-col" aria-roledescription="gallery" aria-label={`${product.name} pictures`}>
      <FigureLabel index={1} title={`${active.label} view`} aside={variant.colorName} className="mb-7 md:mb-8" />
      <div className="group/stage relative">
        <div className="relative aspect-square overflow-hidden rounded-xs ground-surface">
          {slides.map((slide, index) => (
            <div
              key={slide.id}
              aria-hidden={index !== activeIndex}
              className={cn(
                "absolute inset-0 transition-opacity duration-slow ease-out",
                index === activeIndex ? "opacity-100" : "opacity-0",
              )}
            >
              <CutoutImage
                src={slide.url}
                alt={index === activeIndex ? slide.alt : ""}
                sizes={STAGE_SIZES}
                preload={index === 0}
                className="p-[5%]"
              />
            </div>
          ))}
        </div>
        {slides.length > 1 ? (
          <>
            <button type="button" onClick={() => show(activeIndex - 1)} aria-label="Previous view" className={cn(STEP_CLASSES, "left-3")}>
              <ArrowLeft {...ICON_PROPS} className="size-4" />
            </button>
            <button type="button" onClick={() => show(activeIndex + 1)} aria-label="Next view" className={cn(STEP_CLASSES, "right-3")}>
              <ArrowRight {...ICON_PROPS} className="size-4" />
            </button>
          </>
        ) : null}
        <CropMarks className="-inset-3 md:-inset-4" />
      </div>
      <DimensionLine label={product.dimensions} description="Height, width and depth" reveal="load" delay={500} className="mt-8 w-full md:mt-10" />
      {slides.length > 1 ? (
        <ul className="mt-6 grid grid-cols-4 gap-3" aria-label="Views">
          {slides.map((slide, index) => (
            <li key={slide.id}>
              <button
                type="button"
                onClick={() => show(index)}
                aria-pressed={index === activeIndex}
                aria-label={`${slide.label} view`}
                className={cn(
                  "group/thumb relative block aspect-square w-full overflow-hidden rounded-xs ground-surface transition-shadow duration-fast",
                  index === activeIndex ? "shadow-[inset_0_0_0_1px_var(--color-accent-line)]" : "hover:shadow-[inset_0_0_0_1px_var(--color-line-strong)]",
                )}
              >
                <CutoutImage src={slide.url} alt="" sizes={THUMB_SIZES} className="p-[10%]" />
                <span className="absolute bottom-1.5 left-2 type-label text-fg-muted">{padFigure(index + 1)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </figure>
  );
}
