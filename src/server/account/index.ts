import "server-only";

/**
 * Account service: sign-up, sign-in and sign-out, password reset, the profile and the address book of
 * the signed-in customer.
 *
 * Reads (`getAccountProfile`, `getAccountSecurity`, `getAddressBook`, `isPasswordResetLinkUsable`) are
 * request-time and never cached: render them inside `<Suspense>`. Each read resolves the customer from
 * the session itself (and redirects to sign-in when there is none), so it never trusts a user id from
 * its caller. Mutations take the session user the calling Server Action resolved and return
 * `ActionResult`; the ones that start or end sessions write cookies, so call them from Server Actions only.
 */
export {
  EMAIL_TAKEN_MESSAGE,
  INVALID_CREDENTIALS_MESSAGE,
  endCustomerSession,
  registerCustomer,
  signInWithPassword,
  type SignInInput,
} from "./credentials";
export {
  RESET_LINK_LIFETIME_MINUTES,
  isPasswordResetLinkUsable,
  requestPasswordReset,
  resetPassword,
  resetRequestedMessage,
} from "./password-reset";
export {
  PASSWORD_CHANGED_ELSEWHERE_MESSAGE,
  changePassword,
  getAccountProfile,
  getAccountSecurity,
  signOutOtherDevices,
  updateProfile,
} from "./profile";
export { MAX_SAVED_ADDRESSES, deleteAddress, getAddressBook, saveAddress, setDefaultAddress } from "./addresses";
export { ACCOUNT_RATE_LIMITS } from "./rate-limits";
