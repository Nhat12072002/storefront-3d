import type { NextRequest } from "next/server";

import { authorizeRequest } from "@/lib/auth";
import { PICTURE_MAX_BYTES, PICTURE_RULES } from "@/lib/product-pictures";
import { storeRenderedPicture } from "@/server/admin";
import { fail, type ActionResult } from "@/types/action";

const HTTP_CREATED = 201;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_UNSUPPORTED_MEDIA_TYPE = 415;
const HTTP_UNPROCESSABLE = 422;

/** Answers about one staff member's upload: never kept by a browser or a proxy cache. */
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" } as const;

const ACCEPTED_TYPES: ReadonlySet<string> = new Set([PICTURE_RULES.cutout.contentType, PICTURE_RULES.social.contentType]);

function answer(status: number, body: ActionResult<unknown>): Response {
  return Response.json(body, { status, headers: PRIVATE_HEADERS });
}

/**
 * The same check Next runs on Server Actions: the page that sent the request is on this host. Cross-site
 * requests are stopped earlier anyway (the session cookie is SameSite=Lax, and an image Content-Type
 * needs a CORS preflight nobody answers), so this is the last of three locks.
 */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return true;
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0]?.trim();
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** "image/webp; charset=x" → "image/webp". */
function mediaTypeOf(request: NextRequest): string | null {
  const header = request.headers.get("content-type");
  return header ? (header.split(";")[0]?.trim().toLowerCase() ?? null) : null;
}

/** The body, or null as soon as it passes `limit` bytes (the rest is never read). */
async function readBody(request: NextRequest, limit: number): Promise<Uint8Array | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

/**
 * POST /api/admin/products/<productId>/pictures (`routes.api.adminProductPictures`): one picture the
 * product sheet rendered in the browser, sent as the raw file with its type (`image/webp` for a
 * cut-out, `image/jpeg` for the social card). Files go one by one, so no request comes near the
 * Server Action body limit (1 MB by default, which a whole set passes) and none needs raising.
 *
 * - 201 with `{ ok: true, data: { sha256, byteSize } }`: kept, but not shown anywhere until the sheet
 *   saves the set (savePicturesAction).
 * - 404 for anyone without products.pictures: signed out, a customer, a disabled account, staff whose
 *   password change is due or whose role lacks the key (the answer the admin pages give), and for an
 *   unknown product.
 * - 403 when the request comes from another site, 415 for another type, 413 past the size limit,
 *   422 when the file is not what it says (format, pixel size, alpha channel).
 *
 * The checks run in that order (permission, site, type, size), so nobody without the key learns
 * anything else about the route; the body is read only once the first three pass, and never past the
 * size limit.
 */
export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/admin/products/[productId]/pictures">,
): Promise<Response> {
  const staff = await authorizeRequest("products.pictures");
  if (!staff) {
    return new Response("Not found", {
      status: HTTP_NOT_FOUND,
      headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE_HEADERS },
    });
  }
  if (!isSameOrigin(request)) return answer(HTTP_FORBIDDEN, fail("FORBIDDEN", "Send pictures from the product's sheet."));
  const mediaType = mediaTypeOf(request);
  if (mediaType === null || !ACCEPTED_TYPES.has(mediaType)) {
    return answer(HTTP_UNSUPPORTED_MEDIA_TYPE, fail("VALIDATION", "Send a WebP cut-out or a JPEG social card."));
  }
  const bytes = await readBody(request, PICTURE_MAX_BYTES);
  if (!bytes) return answer(HTTP_PAYLOAD_TOO_LARGE, fail("VALIDATION", "The picture is larger than any rendered picture can be."));

  const { productId } = await context.params;
  const result = await storeRenderedPicture(productId, mediaType, bytes);
  if (!result.ok) return answer(result.error.code === "NOT_FOUND" ? HTTP_NOT_FOUND : HTTP_UNPROCESSABLE, result);
  return answer(HTTP_CREATED, result);
}
