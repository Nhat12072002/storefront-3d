import "server-only";

/**
 * Engagement service: newsletter sign-ups and contact messages, plus the abuse guard their
 * public forms share.
 */
export { CONTACT_CONFIRMATION, submitContactMessage } from "./contact";
export { CONTACT_RATE_LIMIT, NEWSLETTER_RATE_LIMIT, getRateLimitMessage, guardPublicForm } from "./form-guard";
export type { FormGuardResult, FormRateLimit } from "./form-guard";
export { NEWSLETTER_CONFIRMATION, subscribeToNewsletter } from "./newsletter";
