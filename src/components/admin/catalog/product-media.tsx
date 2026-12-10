import { AdminFormSection, DefinitionList, ScrollFrame } from "@/components/admin/kit";
import { CutoutImage } from "@/components/product/cutout-image";
import { Swatch } from "@/components/ui/swatch";
import type { AdminModelSummary, AdminProductImage } from "@/server/admin";

/** A picture of the strip, in CSS pixels (w-40). */
const PICTURE_SIZES = "160px";
const CAMEL_CASE_BOUNDARY = /([a-z0-9])([A-Z])/g;
const HYPHENS = /-/g;

/** "cupShape" → "Cup shape", "sport-hook" → "Sport hook": a descriptor token as a person reads it. */
function humanizeToken(token: string): string {
  const words = token.replace(CAMEL_CASE_BOUNDARY, "$1 $2").replace(HYPHENS, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A shape parameter's value: a switch reads Yes or No, a choice reads as words, a count as a figure. */
function formatParamValue(value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return typeof value === "number" ? String(value) : humanizeToken(value);
}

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

export interface ModelSectionProps {
  index: number;
  model: AdminModelSummary | null;
}

/** What the 3D viewer and the renderer draw: the family and its shape, set when the product was created. */
export function ModelSection({ index, model }: ModelSectionProps) {
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-model"
      title="3D model"
      description="The shape the viewer and the picture renderer draw, chosen when the product was created. A colour gets its palette when a variant in it is added."
    >
      {model === null ? (
        <p className="border-y border-line py-5 text-small text-fg-muted">
          No 3D model: its page shows the pictures alone.
        </p>
      ) : model.kind === "gltf" ? (
        <DefinitionList items={[{ term: "Model file", value: model.src, isFigure: true }]} />
      ) : (
        <>
          <DefinitionList
            columns={2}
            items={[
              { term: "Family", value: model.familyLabel },
              ...model.params.map((param) => ({
                term: humanizeToken(param.name),
                value: formatParamValue(param.value),
                isFigure: typeof param.value === "number",
              })),
            ]}
          />
          <div className="flex flex-col gap-3">
            <h3 className="type-label text-fg-muted">Colour palettes</h3>
            <ul className="flex flex-wrap gap-x-5 gap-y-3">
              {model.colorways.map((colorway) => (
                <li key={colorway.key} className="flex items-center gap-2 text-small">
                  <Swatch hex={colorway.hex} size="sm" />
                  <span className="type-figure">{colorway.key}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </AdminFormSection>
  );
}
