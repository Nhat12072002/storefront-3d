import "server-only";

/**
 * Orders service: order history and detail for the signed-in customer, the public tracking lookup,
 * customer cancellation, and the one place order statuses change (`applyOrderTransition`).
 *
 * Reads are request-time and never cached: render them inside `<Suspense>`. Every function checks
 * who is asking, except `applyOrderTransition`, whose caller must (see its contract).
 */
export {
  getOrderForCurrentUser,
  getOrderHistory,
  loadOrderDetail,
  loadOrderTracking,
  ORDER_HISTORY_PAGE_SIZE,
} from "./queries";
export {
  trackOrder,
  TRACK_ORDER_NOT_FOUND_MESSAGE,
  TRACK_ORDER_RATE_LIMITS,
  type TrackOrderRequest,
} from "./track-order";
export { cancelOrderForCustomer, type CancelOrderRequest, type CustomerCancellation } from "./cancel";
export {
  applyOrderTransition,
  recordProviderRefund,
  type OrderTransitionRequest,
  type OrderTransitionResult,
} from "./transition";
export { NOTE_EVENT_TYPE, toOrderDetailDTO, type OrderAudience } from "./mappers";
