/**
 * Result envelope returned by every Server Action and JSON Route Handler.
 * Expected failures (validation, out of stock, wrong password…) are returned, never thrown,
 * so forms can render them. Unexpected failures throw and reach the nearest error boundary.
 */
export type ActionErrorCode =
  | "VALIDATION" // input failed schema validation; see fieldErrors
  | "UNAUTHENTICATED" // no valid session
  | "FORBIDDEN" // signed in but not allowed
  | "NOT_FOUND"
  | "CONFLICT" // e.g. email already registered, duplicate SKU
  | "OUT_OF_STOCK"
  | "COUPON_INVALID"
  | "RATE_LIMITED"
  | "PAYMENT_FAILED"
  | "INTERNAL";

export interface ActionError {
  code: ActionErrorCode;
  /** Human-readable, safe to show to the visitor. */
  message: string;
  /** Per-field messages keyed by form field name. */
  fieldErrors?: Record<string, string[]>;
}

export type ActionResult<TData = undefined> =
  | { ok: true; data: TData; message?: string }
  | { ok: false; error: ActionError };

export function ok(): ActionResult<undefined>;
export function ok<TData>(data: TData, message?: string): ActionResult<TData>;
export function ok<TData>(data?: TData, message?: string): ActionResult<TData | undefined> {
  return message === undefined ? { ok: true, data } : { ok: true, data, message };
}

export function fail(
  code: ActionErrorCode,
  message: string,
  fieldErrors?: Record<string, string[]>,
): { ok: false; error: ActionError } {
  return { ok: false, error: fieldErrors ? { code, message, fieldErrors } : { code, message } };
}

/**
 * State shape for forms driven by `useActionState`.
 * `values` echoes back what the visitor typed so inputs keep their content after a failed submit.
 */
export interface FormState<TData = undefined> {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string[]>;
  values?: Record<string, string>;
  data?: TData;
}

export const IDLE_FORM_STATE: FormState<never> = { status: "idle" };
