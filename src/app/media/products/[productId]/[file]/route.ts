import type { NextRequest } from "next/server";

import { parseStoredPictureRequest, readStoredPicture } from "@/server/media/stored-pictures";

const HTTP_NOT_MODIFIED = 304;
const HTTP_NOT_FOUND = 404;

/** A year: the longest lifetime caches honour. The name changes whenever the bytes do. */
const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";

function notFound(): Response {
  // Not cached: a set being rendered right now may store this very file a moment later.
  return new Response("Not found", {
    status: HTTP_NOT_FOUND,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** The entity tag of a file: its content hash, quoted. */
function entityTag(sha256: string): string {
  return `"${sha256}"`;
}

function isCachedCopy(request: NextRequest, tag: string): boolean {
  const header = request.headers.get("if-none-match");
  return header !== null && header.split(",").some((candidate) => candidate.trim().replace(/^W\//, "") === tag);
}

/**
 * GET /media/products/<productId>/<name>.<sha256>.<webp|jpg>: a picture rendered in the admin
 * (src/lib/product-images.ts names them), from the database, so every instance of the store serves it
 * and a new deploy keeps it. The name carries the SHA-256 of the bytes, so the response is cached for
 * a year as immutable, and a browser that already holds it gets 304 without a database read. An
 * unknown file, or one whose extension does not match its type, is a bare 404 that nobody caches.
 *
 * The params are request data: the handler runs per request and is never prerendered.
 */
export async function GET(request: NextRequest, context: RouteContext<"/media/products/[productId]/[file]">): Promise<Response> {
  const { productId, file } = await context.params;
  const wanted = parseStoredPictureRequest(productId, file);
  if (!wanted) return notFound();
  const tag = entityTag(wanted.sha256);
  if (isCachedCopy(request, tag)) {
    return new Response(null, { status: HTTP_NOT_MODIFIED, headers: { ETag: tag, "Cache-Control": IMMUTABLE_CACHE } });
  }

  const picture = await readStoredPicture(productId, file);
  if (!picture) return notFound();
  return new Response(picture.bytes, {
    headers: {
      "Content-Type": picture.contentType,
      "Content-Length": String(picture.byteSize),
      "Cache-Control": IMMUTABLE_CACHE,
      ETag: tag,
    },
  });
}
