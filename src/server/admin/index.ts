import "server-only";

/**
 * Admin services: everything the admin pages read and change. Every read and write checks its own
 * permission (`requirePermission` for a read, `authorize` for a write, src/lib/auth/access.ts), on top
 * of the page and the action that call it; the one exception, `endAppearancePreview`, only takes the
 * caller's own draft away. Reads are request-time data and never cached: render them inside <Suspense>.
 *
 * Only what a page or an action may call is exported. A helper that acts on an account other than
 * the caller's (deleting someone's appearance draft, say) stays private to its module, and the access
 * services in ./access, which run inside their own transaction, are imported from there by path.
 *
 * The permission matrix (tests/integration/admin-permission-matrix.test.ts) tries every service
 * exported here and by the access read and write modules as each kind of visitor: a new export needs
 * a row there, or a place on its list of constants and pure helpers.
 */
export { getAdminNavCounts, ORDER_STATUSES_TO_FULFIL, type AdminNavCounts } from "./nav-counts";
export {
  APPEARANCE_REVISION_LIMIT,
  endAppearancePreview,
  getAdminAppearance,
  getAppearancePreview,
  restoreAppearanceRevision,
  saveAppearance,
  saveAppearanceDraft,
  type AdminAppearance,
  type AppearanceRevisionRow,
  type SavedAppearance,
} from "./appearance";
export { getAdminSeasons, saveSeasons, type AdminSeasons } from "./seasons";
export {
  countPendingReviews,
  listAdminReviews,
  setReviewStatus,
  type AdminReviewRow,
  type ReviewStatusResult,
} from "./reviews";
export {
  countNewMessages,
  getAdminMessage,
  listAdminMessages,
  markMessageRead,
  setMessageStatus,
  type AdminMessageDetail,
  type AdminMessageOrder,
  type AdminMessageRow,
  type MessageStatusResult,
} from "./messages";
export {
  formatSubscribersCsv,
  getNewsletterFigures,
  listNewsletterSubscribers,
  listNewsletterSubscribersForExport,
  NEWSLETTER_RECENT_DAYS,
  removeNewsletterSubscriber,
  toCsvField,
  type AdminSubscriberRow,
  type NewsletterFigures,
} from "./newsletter";
export {
  BEST_SELLER_LIMIT,
  dashboardWindows,
  getBestSellers,
  getDailyRevenue,
  getDashboardSales,
  getDashboardWorkWaiting,
  getRecentOrders,
  RECENT_ORDER_LIMIT,
  SALE_STATUSES,
  type BestSeller,
  type DailyRevenuePoint,
  type DashboardDailyRevenue,
  type DashboardSales,
  type DashboardWindow,
  type DashboardWindows,
  type DashboardWorkWaiting,
  type RecentOrder,
  type SalesFigures,
} from "./dashboard";
export {
  addAdminOrderNote,
  changeAdminOrder,
  getAdminOrderSheet,
  listAdminOrders,
  ORDER_STEP_REQUIREMENT,
  type AdminOrderAccount,
  type AdminOrderChange,
  type AdminOrderEvent,
  type AdminOrderPayment,
  type AdminOrderRow,
  type AdminOrderSheet,
  type AdminOrderSheetAllowed,
} from "./orders";
export {
  CUSTOMER_SHEET_LIMITS,
  findStaffAccountHref,
  getAdminCustomer,
  listAdminCustomers,
  SIGN_OUT_SELF_MESSAGE,
  signOutCustomerEverywhere,
  SPEND_STATUSES,
  type AdminCustomerDetail,
  type AdminCustomerFigures,
  type AdminCustomerOrder,
  type AdminCustomerProfile,
  type AdminCustomerRecords,
  type AdminCustomerReview,
  type AdminCustomerSession,
} from "./customers";
export {
  COUPON_NOT_FOUND_MESSAGE,
  createCoupon,
  deleteCoupon,
  disableCoupon,
  getAdminCoupon,
  listAdminCoupons,
  updateCoupon,
  type AdminCouponDetail,
  type AdminCouponRow,
  type AdminCouponUsage,
  type SavedCoupon,
} from "./coupons";
export {
  addProductVariant,
  archiveProduct,
  categoryHoldMessage,
  createProduct,
  deleteCategory,
  getAdminProductFormOptions,
  getAdminProductSheet,
  getProductListFilterOptions,
  listAdminCategories,
  listAdminProducts,
  SAVE_PRODUCT_REQUIREMENT,
  saveCategory,
  savePictures,
  saveProduct,
  saveProductStock,
  sheetStockLevel,
  storeRenderedPicture,
  type AdminCategoryRow,
  type AdminColorOption,
  type AdminCollectionOption,
  type AdminModelSummary,
  type AdminOption,
  type AdminPictures,
  type AdminPicturesState,
  type AdminPictureSlot,
  type AdminProductFormOptions,
  type AdminProductImage,
  type AdminProductRow,
  type AdminProductSheet,
  type AdminProductSheetAccess,
  type AdminStockLevel,
  type AdminVariantRow,
  type CatalogWrite,
  type ProductListFilterOptions,
  type UploadedPicture,
} from "./catalog";
