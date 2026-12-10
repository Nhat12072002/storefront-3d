import "server-only";

/**
 * The admin catalogue: products (list, sheet, create, save, archive, variants, pictures) and
 * categories. Each module reads or writes one thing; the actions call these and expire the tags each
 * write returns.
 */
export { categoryHoldMessage, deleteCategory, listAdminCategories, saveCategory } from "./categories";
export { savePictures, storeRenderedPicture, type UploadedPicture } from "./pictures";
export { addProductVariant, createProduct } from "./product-create";
export { getProductListFilterOptions, listAdminProducts, type ProductListFilterOptions } from "./product-list";
export { archiveProduct, saveProduct } from "./product-save";
export { getAdminProductFormOptions, getAdminProductSheet, sheetStockLevel } from "./product-sheet";
export type {
  AdminCategoryRow,
  AdminColorOption,
  AdminCollectionOption,
  AdminModelSummary,
  AdminOption,
  AdminPictures,
  AdminPicturesState,
  AdminPictureSlot,
  AdminProductFormOptions,
  AdminProductImage,
  AdminProductRow,
  AdminProductSheet,
  AdminStockLevel,
  AdminVariantRow,
  CatalogWrite,
} from "./types";
