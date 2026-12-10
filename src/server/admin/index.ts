import "server-only";

/**
 * Admin services: everything the admin pages read and change. Every function checks the admin
 * itself (`requireAdmin()`), on top of the page and the action that call it. Reads are request-time
 * data and never cached: render them inside <Suspense>.
 */
export { getAdminNavCounts, ORDER_STATUSES_TO_FULFIL, type AdminNavCounts } from "./nav-counts";
export {
  APPEARANCE_REVISION_LIMIT,
  deleteAppearanceDraft,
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
  type AdminOrderAccount,
  type AdminOrderChange,
  type AdminOrderEvent,
  type AdminOrderPayment,
  type AdminOrderRow,
  type AdminOrderSheet,
} from "./orders";
export {
  CUSTOMER_SHEET_LIMITS,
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
  saveCategory,
  saveProduct,
  sheetStockLevel,
  type AdminCategoryRow,
  type AdminColorOption,
  type AdminCollectionOption,
  type AdminModelSummary,
  type AdminOption,
  type AdminProductFormOptions,
  type AdminProductImage,
  type AdminProductRow,
  type AdminProductSheet,
  type AdminStockLevel,
  type AdminVariantRow,
  type CatalogWrite,
  type ProductListFilterOptions,
} from "./catalog";
