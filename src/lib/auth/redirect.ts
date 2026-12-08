/**
 * Redirect targets used by the auth flows. Pure functions: safe to unit test and to import from src/proxy.ts.
 */
import { routes } from "@/config/routes";

/**
 * Name of the query parameter (on the sign-in URL, see `routes.signIn`) and of the hidden form field that
 * carries the page to return to after signing in.
 */
export const NEXT_PATH_PARAM = "next";

/** Query flag on the sign-in URL after a completed password reset; the sign-in page shows a confirmation. */
export const PASSWORD_RESET_NOTICE = { param: "reset", value: "success" } as const;

const MAX_REDIRECT_PATH_LENGTH = 2048;

/** Browsers drop tabs and line breaks while parsing a URL, which would turn "/\t/host" into "//host". */
const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f]/;

/** Placeholder origin used only to resolve a candidate; a different resulting origin means "not ours". */
const RESOLUTION_ORIGIN = "http://redirect.invalid";

/**
 * Return `candidate` when it is a same-origin relative path, otherwise `fallback`.
 *
 * Accepted: a string that starts with exactly one "/" and contains no backslash or control character.
 * Rejected: absolute URLs, scheme-relative URLs ("//host"), "/\host" (browsers read "\" as "/"), and paths
 * such as "/.//host" that only become scheme-relative after dot-segment normalisation.
 */
export function safeRedirectPath(candidate: unknown, fallback: string): string {
  if (typeof candidate !== "string") return fallback;
  if (candidate.length === 0 || candidate.length > MAX_REDIRECT_PATH_LENGTH) return fallback;
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return fallback;
  if (candidate.includes("\\") || CONTROL_CHARACTER_PATTERN.test(candidate)) return fallback;

  const resolved = URL.parse(candidate, RESOLUTION_ORIGIN);
  if (!resolved || resolved.origin !== RESOLUTION_ORIGIN) return fallback;

  const normalizedPath = `${resolved.pathname}${resolved.search}${resolved.hash}`;
  return normalizedPath.startsWith("//") ? fallback : normalizedPath;
}

/** Where a completed password reset sends the visitor. */
export function signInAfterPasswordResetPath(): string {
  const query = new URLSearchParams({ [PASSWORD_RESET_NOTICE.param]: PASSWORD_RESET_NOTICE.value });
  return `${routes.signIn()}?${query.toString()}`;
}
