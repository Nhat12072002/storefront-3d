import type { NextRequest } from "next/server";

import { toFieldErrors } from "@/lib/validation/address";
import { searchSuggestQuerySchema } from "@/lib/validation/listing";
import { searchSuggestions } from "@/server/catalog";
import { fail } from "@/types/action";
import type { SearchSuggestionsDTO } from "@/types/catalog";

const HTTP_BAD_REQUEST = 400;

/**
 * GET /api/search/suggest?q=<text>: suggestions for the search overlay (`routes.api.searchSuggest`).
 *
 * - 200 with a SearchSuggestionsDTO. A missing or blank `q` gives the empty result.
 * - 400 with an ActionResult failure (`{ ok: false, error }`, code VALIDATION) when `q` is longer
 *   than the search limit.
 *
 * Reading the query string is request data, so this handler runs per request and is never
 * prerendered (docs/NEXT16-NOTES.md section 13). That read signals the bail-out by throwing, which is
 * why it stays outside any try/catch. The suggestions themselves come from the cached catalog service,
 * which keys its cache on the normalised query.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const parsed = searchSuggestQuerySchema.safeParse({ q: request.nextUrl.searchParams.get("q") ?? "" });
  if (!parsed.success) {
    const fieldErrors = toFieldErrors(parsed.error);
    const message = fieldErrors.q?.[0] ?? "Check the search text and try again.";
    return Response.json(fail("VALIDATION", message, fieldErrors), { status: HTTP_BAD_REQUEST });
  }

  const suggestions: SearchSuggestionsDTO = await searchSuggestions(parsed.data.q);
  return Response.json(suggestions);
}
