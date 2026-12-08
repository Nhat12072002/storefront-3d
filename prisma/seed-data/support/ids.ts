/**
 * Deterministic primary keys for seeded rows.
 *
 * The schema generates cuid() keys by default, which would change on every reseed. Seeded rows instead
 * get a key derived from what the row is ("product" + its slug, "order" + its position), so a reseed
 * recreates every row under the same id. Admin URLs, cached catalog reads in a running dev server and
 * ids captured in tests therefore survive `npm run db:seed`.
 *
 * The format mirrors a cuid ("c" followed by 24 lowercase base-36 characters) so id validators accept it.
 */
import { createHash } from "node:crypto";

const ID_PREFIX = "c";
const ID_BODY_LENGTH = 24;
const BASE_36 = 36;

export type SeedIdKind =
  | "user"
  | "address"
  | "brand"
  | "category"
  | "collection"
  | "product"
  | "variant"
  | "inventory"
  | "image"
  | "review"
  | "coupon"
  | "shipping-method"
  | "order"
  | "order-item"
  | "order-event"
  | "payment"
  | "subscriber"
  | "contact-message";

export function seedId(kind: SeedIdKind, key: string): string {
  const digest = createHash("sha256").update(`${kind}:${key}`).digest("hex");
  const body = BigInt(`0x${digest}`).toString(BASE_36).padStart(ID_BODY_LENGTH, "0");
  return `${ID_PREFIX}${body.slice(0, ID_BODY_LENGTH)}`;
}
