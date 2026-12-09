import "server-only";

/**
 * Admin services: everything the admin pages read and change. Every function checks the admin
 * itself (`requireAdmin()`), on top of the page and the action that call it. Reads are request-time
 * data and never cached: render them inside <Suspense>.
 */
export { getAdminNavCounts, ORDER_STATUSES_TO_FULFIL, type AdminNavCounts } from "./nav-counts";
