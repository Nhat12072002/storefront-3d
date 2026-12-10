/**
 * A season's ribbon links to a path in the store ("/shop/headphones?sort=newest") or to an https
 * address elsewhere, never to a script URL or another scheme. Kept apart from the schema so the
 * store's ribbon can check a link without loading Zod.
 */
export function isSafeHref(value: string): boolean {
  if (value.startsWith("/")) return !value.startsWith("//") && !value.startsWith("/\\") && !/[\s<>"]/.test(value);
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}
