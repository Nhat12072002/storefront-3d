"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";

import { AdminFormSection, DefinitionList } from "@/components/admin/kit";
import { ICON_PROPS } from "@/components/ui/icon";
import { Swatch } from "@/components/ui/swatch";
import type { AdminModelSummary } from "@/server/admin";

import { isSameModel, ModelFields, type ModelFieldsValue } from "./model-fields";
import { useSectionLock, type SheetSectionProps } from "./sheet-context";
import { SectionLockNote } from "./sheet-sections";

const CHANGED_MODEL_NOTE = "Its pictures show the saved shape. Save the sheet, then render them again under Pictures.";

/** The family and shape a procedural model is saved with; null for a model file or no model. */
function savedValueOf(model: AdminModelSummary | null): ModelFieldsValue | null {
  return model?.kind === "procedural" ? { family: model.family, params: model.params } : null;
}

/**
 * What the 3D viewer and the picture renderer draw: the family and its shape, editable, and the
 * palette of each colour, read-only (a colour gets its palette when a variant in it is added). A
 * product drawn from a model file shows the file instead. While the fields differ from what is saved,
 * a note says the pictures will need drawing again: the pictures section below asks once it is saved.
 */
export function ModelSection({ index, sheet, options, fieldError }: SheetSectionProps) {
  const { model } = sheet;
  const saved = savedValueOf(model);
  const [value, setValue] = useState<ModelFieldsValue>(saved ?? { family: "", params: {} });
  const [lastSaved, setLastSaved] = useState(saved);
  const lock = useSectionLock(sheet.access.locks.content);

  // A save that changed the model (or another tab's) arrives as new props: the fields follow it.
  if (!isSameValue(saved, lastSaved, options.familyParams)) {
    setLastSaved(saved);
    setValue(saved ?? { family: "", params: {} });
  }

  if (model?.kind === "gltf") {
    return (
      <AdminFormSection
        index={index}
        id="product-sheet-model"
        title="3D model"
        description="Drawn from a model file, so its shape is the file's own. The viewer and the picture renderer use it as it is."
      >
        <DefinitionList items={[{ term: "Model file", value: model.src, isFigure: true }]} />
      </AdminFormSection>
    );
  }

  const isChanged = saved !== null && value.family !== "" && !isSameModel(value, saved, options.familyParams);
  const hasPictures = sheet.pictures.state !== "none" && sheet.pictures.state !== "unavailable";
  const note = isChanged && hasPictures ? CHANGED_MODEL_NOTE : "";

  return (
    <AdminFormSection
      index={index}
      id="product-sheet-model"
      title="3D model"
      description="The shape the 3D viewer and the picture renderer draw. Each colour keeps its palette when the family changes."
    >
      <SectionLockNote lock={lock} />
      <ModelFields
        families={options.families}
        familyParams={options.familyParams}
        value={value}
        onChange={setValue}
        saved={saved}
        placeholder={saved ? undefined : "No 3D model"}
        familyHint={
          saved
            ? "Changing it changes the product's page at once, and its pictures once they are rendered again."
            : "Without one, its page shows the pictures alone and none can be rendered."
        }
        fieldError={fieldError}
        lock={lock}
      />
      {/* Always in the page, so the note is announced when it appears; the visible copy is for the eye. */}
      <p role="status" className="sr-only">
        {note}
      </p>
      {note ? (
        <p aria-hidden="true" className="flex items-start gap-2 text-small text-fg">
          <TriangleAlert {...ICON_PROPS} className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>{note}</span>
        </p>
      ) : null}
      {model?.kind === "procedural" ? (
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
      ) : null}
    </AdminFormSection>
  );
}

function isSameValue(
  first: ModelFieldsValue | null,
  second: ModelFieldsValue | null,
  familyParams: SheetSectionProps["options"]["familyParams"],
): boolean {
  if (first === null || second === null) return first === second;
  return isSameModel(first, second, familyParams);
}
