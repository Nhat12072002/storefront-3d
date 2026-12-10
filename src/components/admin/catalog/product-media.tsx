import { AdminFormSection, ScrollFrame } from "@/components/admin/kit";
import { CutoutImage } from "@/components/product/cutout-image";
import type { AdminProductImage } from "@/server/admin";

/** A picture of the strip, in CSS pixels (w-40). */
const PICTURE_SIZES = "160px";
export interface PicturesSectionProps {
  index: number;
  images: readonly AdminProductImage[];
}

/**
 * The product's pictures as the store shows them, read-only: they are rendered from the 3D model
 * (npm run assets:render), not uploaded. Each carries its alt text, which is what a screen reader
 * says in its place, printed under it.
 */
export function PicturesSection({ index, images }: PicturesSectionProps) {
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-pictures"
      title="Pictures"
      description="Rendered from the 3D model by the picture renderer, one set per colour. Read-only here; under each, the alt text screen readers say for it."
    >
      {images.length === 0 ? (
        <p className="border-y border-line py-5 text-small text-fg-muted">
          No picture yet. Run the renderer to draw this product&apos;s pictures from its 3D model.
        </p>
      ) : (
        <ScrollFrame label="Pictures">
          <ul className="flex gap-4 pb-3">
            {images.map((image) => (
              <li key={image.id} className="w-40 shrink-0">
                <figure className="flex flex-col gap-2">
                  <div className="relative aspect-square overflow-hidden rounded-xs bg-surface">
                    <CutoutImage src={image.url} alt="" sizes={PICTURE_SIZES} className="p-[6%]" />
                  </div>
                  <figcaption className="flex flex-col gap-1">
                    {image.colorKey ? <span className="type-label text-fg-muted">{image.colorKey}</span> : null}
                    <span className="text-caption text-fg">{image.alt || "No alt text"}</span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </ScrollFrame>
      )}
    </AdminFormSection>
  );
}
