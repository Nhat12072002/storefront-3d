/**
 * What every section of the product sheet receives. Field errors come from the last answer of the
 * server, keyed by the names the fields post ("slug", "variants.2.sku"). What the role may change
 * rides on the sheet (`sheet.access`), decided on the server.
 */
import { useId } from "react";

import { LOCKED_CONTROL_CLASSES } from "@/components/admin/kit";
import type { CatalogLimits } from "@/lib/validation/admin/catalog";
import { cn } from "@/lib/utils";
import type { AdminProductFormOptions, AdminProductSheet } from "@/server/admin";

export type FieldErrorOf = (name: string) => string | undefined;

export interface SheetSectionProps {
  /** The section's place in the sheet, printed "01". */
  index: number;
  sheet: AdminProductSheet;
  options: AdminProductFormOptions;
  /** CATALOG_LIMITS, passed from the server so the browser does not load the schemas. */
  limits: CatalogLimits;
  fieldError: FieldErrorOf;
}

/** The first error under a name or any of its rows: "collectionIds" covers "collectionIds.2". */
export function firstErrorUnder(fieldError: FieldErrorOf, name: string, rowCount: number): string | undefined {
  return fieldError(name) ?? Array.from({ length: rowCount }, (_, index) => fieldError(`${name}.${index}`)).find(Boolean);
}

/**
 * A group's lock in one section: the LockedNote's words and the id its controls point at. Locked
 * controls still post their values (the sheet validates as a whole); the save ignores them.
 */
export interface SectionLock {
  note: string;
  id: string;
}

/** The lock of a section from the server's note, or null when the role may change it. */
export function useSectionLock(note: string | null): SectionLock | null {
  const id = useId();
  return note === null ? null : { note, id };
}

/**
 * A text box under a lock: read-only (it still posts its value), described by the note, drawn as
 * fixed. Spread it on an Input or Textarea; `className` keeps the box's own classes.
 */
export function lockedTextProps(lock: SectionLock | null, className?: string) {
  return lock
    ? { readOnly: true, "aria-describedby": lock.id, className: cn(className, LOCKED_CONTROL_CLASSES) }
    : { className };
}

/**
 * A choice under a lock (select, checkbox, radio, switch): disabled, described by the note. A
 * disabled control posts nothing, so render LockedValues of the same name beside it.
 */
export function lockedChoiceProps(lock: SectionLock | null, describedBy?: string) {
  return lock ? { disabled: true, "aria-describedby": [describedBy, lock.id].filter(Boolean).join(" ") } : {};
}
