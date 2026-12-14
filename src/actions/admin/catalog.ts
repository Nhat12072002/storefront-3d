"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";

import { routes } from "@/config/routes";
import { can } from "@/domain/access/can";
import { authorize } from "@/lib/auth";
import { isFormChecked, readFormFields } from "@/lib/validation/account";
import { toFieldErrors } from "@/lib/validation/address";
import {
  categorySchema,
  picturesSaveSchema,
  productCreateSchema,
  productSheetSchema,
  productStockSchema,
  recordIdSchema,
  variantCreateSchema,
} from "@/lib/validation/admin/catalog";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import {
  addProductVariant,
  archiveProduct,
  createProduct,
  deleteCategory,
  saveCategory,
  savePictures,
  saveProduct,
  type CatalogWrite,
} from "@/server/admin";
import { SAVE_PRODUCT_REQUIREMENT } from "@/server/admin/catalog/sheet-access";
import { saveProductStock } from "@/server/admin/catalog/stock";
import { fail, ok, type ActionError, type ActionResult, type FormState } from "@/types/action";

import { refused, refusedForm } from "./refused";

/*
 * The catalogue actions of the admin. Each one checks the staff member's permission before it reads
 * its input (actions are public endpoints; a refusal re-renders the page, so the control the role
 * lacks goes away), validates it with the catalogue schemas (ids included: the services then check
 * them against the database), calls the catalogue service, which checks the permission again and
 * writes only what the role may change, expires the store's cache tags the write made stale
 * (updateTag: the next store render reads the change) and re-renders the admin page that made it
 * (refresh, which also drops the pages kept for back and forward).
 *
 * Forms post a table's rows as repeated fields named `<table>.<field>`, once per row in the rows'
 * order ("variants.sku"); errors come back keyed by the row's place ("variants.2.sku"). The 3D
 * model's shape params post one field each, named `params.<param>` ("params.cupShape").
 */

const RELOAD_MESSAGE = "This page is out of date. Reload it and try again.";

const VARIANT_FIELDS = ["id", "sku", "price", "compareAtPrice", "stock", "stockWas"] as const;
const STOCK_FIELDS = ["id", "stock", "stockWas"] as const;
const SPEC_FIELDS = ["group", "label", "value"] as const;
const FAQ_FIELDS = ["question", "answer"] as const;
const SHEET_TEXT_FIELDS = [
  "name",
  "slug",
  "tagline",
  "description",
  "materials",
  "dimensions",
  "weightGrams",
  "brandId",
  "categoryId",
  "status",
  "badge",
  "basePrice",
  "compareAtPrice",
  "tags",
  "highlights",
  "defaultVariantId",
  "seoTitle",
  "seoDescription",
] as const;
const CREATE_FIELDS = ["name", "slug", "brandId", "categoryId", "family", "basePrice", "colorKey", "sku", "stock"] as const;
const PARAM_PREFIX = "params.";
const VARIANT_CREATE_FIELDS = ["colorKey", "finish", "size", "sku", "price", "stock"] as const;
const CATEGORY_FIELDS = ["categoryId", "name", "slug", "description", "position", "parentId", "imageUrl"] as const;

function readList(formData: FormData, name: string): string[] {
  return formData.getAll(name).filter((value): value is string => typeof value === "string");
}

/** A table's rows, rebuilt from its repeated fields (see the note at the top). */
function readRows<TField extends string>(
  formData: FormData,
  table: string,
  fields: readonly TField[],
): Array<Record<TField, string>> {
  const columns = fields.map((field) => readList(formData, `${table}.${field}`));
  const rowCount = Math.max(0, ...columns.map((column) => column.length));
  return Array.from(
    { length: rowCount },
    (_, index) => Object.fromEntries(fields.map((field, column) => [field, columns[column]?.[index] ?? ""])) as Record<TField, string>,
  );
}

/** The 3D model's shape params, by param name ("params.cupShape" → cupShape). */
function readParams(formData: FormData): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    if (name.startsWith(PARAM_PREFIX) && typeof value === "string") params[name.slice(PARAM_PREFIX.length)] = value;
  }
  return params;
}

/**
 * A field the form may not have at all or may leave blank: the family of a product drawn from a
 * model file (no field), or of one without a model that keeps none ("No 3D model").
 */
function readOptionalField(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** A list editor's row left entirely blank is dropped; null keeps its place, so the others' errors land on them. */
function blankRowToNull<TRow extends Record<string, string>>(row: TRow): TRow | null {
  return Object.values(row).every((value) => value.trim() === "") ? null : row;
}

function readProductSheet(formData: FormData) {
  return {
    ...readFormFields(formData, SHEET_TEXT_FIELDS),
    isFeatured: isFormChecked(formData, "isFeatured"),
    collectionIds: readList(formData, "collectionIds"),
    variants: readRows(formData, "variants", VARIANT_FIELDS),
    specs: readRows(formData, "specs", SPEC_FIELDS).map(blankRowToNull),
    faqs: readRows(formData, "faqs", FAQ_FIELDS).map(blankRowToNull),
    family: readOptionalField(formData, "family"),
    params: readParams(formData),
  };
}

function invalid(error: z.ZodError): FormState {
  return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(error) };
}

function toErrorState(error: ActionError): FormState {
  return { status: "error", message: error.message, fieldErrors: error.fieldErrors };
}

/**
 * Expires what the write made stale in the store, re-renders this admin page, and passes the answer
 * on. A refusal from the service (the role changed since the action's own check, or a status move it
 * may not make) re-renders the page as the action's refusal does.
 */
function settle<TData>(result: ActionResult<CatalogWrite<TData>>): ActionResult<TData> {
  if (!result.ok) return result.error.code === "FORBIDDEN" ? refused(result) : result;
  for (const tag of result.data.expiredTags) updateTag(tag);
  refresh();
  return ok(result.data.data, result.message);
}

function toFormState<TData>(result: ActionResult<TData>): FormState {
  return result.ok ? { status: "success", message: result.message } : toErrorState(result.error);
}

/** Create a draft product with one variant and a 3D model, then open its sheet. A draft is in no store read: nothing expires. */
export async function createProductAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("products.create");
  if (!auth.ok) return refusedForm(auth);
  const parsed = productCreateSchema.safeParse({ ...readFormFields(formData, CREATE_FIELDS), params: readParams(formData) });
  if (!parsed.success) return invalid(parsed.error);

  const result = await createProduct(parsed.data);
  if (!result.ok) return result.error.code === "FORBIDDEN" ? refusedForm(result) : toErrorState(result.error);
  redirect(routes.adminProduct(result.data.productId));
}

/**
 * Save the product sheet, bound to the product on its page. Any key that changes part of the sheet
 * opens it; the service then writes only the groups the role holds (locked fields post their values
 * unchanged, and a tampered one is ignored). A conflict (a stock count an order changed meanwhile, a
 * variant added elsewhere) re-renders the page all the same: what was typed stays, and saving again
 * compares with the record as it now is.
 */
export async function saveProductAction(productId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize(SAVE_PRODUCT_REQUIREMENT);
  if (!auth.ok) return refusedForm(auth);
  const id = recordIdSchema.safeParse(productId);
  if (!id.success) return { status: "error", message: RELOAD_MESSAGE };
  const parsed = productSheetSchema.safeParse(readProductSheet(formData));
  if (!parsed.success) return invalid(parsed.error);

  const result = await saveProduct(id.data, parsed.data);
  if (!result.ok && result.error.code === "CONFLICT") refresh();
  return toFormState(settle(result));
}

/**
 * Save the stock form, bound to the product on its sheet: the units on the shelf of a role that may
 * count stock and change nothing else there. A count an order changed meanwhile comes back under its
 * row, and the page re-renders with the count as it now is.
 */
export async function saveProductStockAction(productId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("products.stock");
  if (!auth.ok) return refusedForm(auth);
  const id = recordIdSchema.safeParse(productId);
  if (!id.success) return { status: "error", message: RELOAD_MESSAGE };
  const parsed = productStockSchema.safeParse({ variants: readRows(formData, "variants", STOCK_FIELDS) });
  if (!parsed.success) return invalid(parsed.error);

  const result = await saveProductStock(id.data, parsed.data.variants);
  if (!result.ok && result.error.code === "CONFLICT") refresh();
  return toFormState(settle(result));
}

/** Archive a product, bound to it on its sheet (ConfirmDialog). */
export async function archiveProductAction(productId: string): Promise<ActionResult> {
  const auth = await authorize("products.archive");
  if (!auth.ok) return refused(auth);
  const id = recordIdSchema.safeParse(productId);
  if (!id.success) return fail("VALIDATION", RELOAD_MESSAGE);
  return settle(await archiveProduct(id.data));
}

/**
 * Add a variant to a product, bound to it on its sheet (the add-variant dialog). Adding one is a
 * details change; without the keys for prices and stock the variant sells at the product's price and
 * starts with none on the shelf (the dialog does not ask, and the service applies the same rule).
 */
export async function addVariantAction(productId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("products.edit");
  if (!auth.ok) return refusedForm(auth);
  const { access } = auth.data;
  const id = recordIdSchema.safeParse(productId);
  if (!id.success) return { status: "error", message: RELOAD_MESSAGE };
  const fields = readFormFields(formData, VARIANT_CREATE_FIELDS);
  if (!can(access, "products.price")) fields.price = "";
  if (!can(access, "products.stock")) fields.stock = "0";
  const parsed = variantCreateSchema.safeParse(fields);
  if (!parsed.success) return invalid(parsed.error);
  return toFormState(settle(await addProductVariant(id.data, parsed.data)));
}

/** Add a category (no id posted) or change one (the category dialog). */
export async function saveCategoryAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorize("categories.manage");
  if (!auth.ok) return refusedForm(auth);
  const parsed = categorySchema.safeParse(readFormFields(formData, CATEGORY_FIELDS));
  if (!parsed.success) return invalid(parsed.error);
  return toFormState(settle(await saveCategory(parsed.data)));
}

/** Delete an empty category, bound to it in the list (ConfirmDialog). */
export async function deleteCategoryAction(categoryId: string): Promise<ActionResult> {
  const auth = await authorize("categories.manage");
  if (!auth.ok) return refused(auth);
  const id = recordIdSchema.safeParse(categoryId);
  if (!id.success) return fail("VALIDATION", RELOAD_MESSAGE);
  return settle(await deleteCategory(id.data));
}

/**
 * Save a set of pictures rendered in the browser as the product's pictures, bound to it on its sheet.
 * The files were uploaded one by one (src/app/api/admin/products/[productId]/pictures); this names
 * them by slot, with the fingerprint of the product they were drawn from. A refusal (the product
 * changed meanwhile, a file is missing) asks for a new render and changes nothing.
 */
export async function savePicturesAction(productId: string, input: unknown): Promise<ActionResult<{ count: number }>> {
  const auth = await authorize("products.pictures");
  if (!auth.ok) return refused(auth);
  const id = recordIdSchema.safeParse(productId);
  if (!id.success) return fail("VALIDATION", RELOAD_MESSAGE);
  const parsed = picturesSaveSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "These pictures cannot be saved. Render them again.");
  return settle(await savePictures(id.data, parsed.data));
}
