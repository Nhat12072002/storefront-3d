import "server-only";

/**
 * Admin services: everything the admin pages read and change. Every function checks the admin
 * itself (`requireAdmin()`), on top of the page and the action that call it. Reads are request-time
 * data and never cached: render them inside <Suspense>.
 */
export { getAdminNavCounts, ORDER_STATUSES_TO_FULFIL, type AdminNavCounts } from "./nav-counts";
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
