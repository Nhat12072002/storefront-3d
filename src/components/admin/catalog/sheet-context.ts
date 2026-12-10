/**
 * What every section of the product sheet receives. Field errors come from the last answer of the
 * server, keyed by the names the fields post ("slug", "variants.2.sku").
 */
import type { CatalogLimits } from "@/lib/validation/admin/catalog";
import type { AdminProductFormOptions, AdminProductSheet } from "@/server/admin";

export type FieldErrorOf = (name: string) => string | undefined;

/** The sheet numbers its fields 01 to 09; the read-only sections the page passes in follow. */
export const READ_ONLY_SECTION_START = 10;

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
