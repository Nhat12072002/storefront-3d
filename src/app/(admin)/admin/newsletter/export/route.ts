import type { NextRequest } from "next/server";

import { STORE } from "@/config/store";
import { authorizeRequest } from "@/lib/auth";
import { SUBSCRIBER_LIST, subscriberExportFilters } from "@/lib/validation/admin/engagement";
import { checkRateLimits } from "@/server/account/rate-limits";
import { formatSubscribersCsv, listNewsletterSubscribersForExport } from "@/server/admin";
import { recordExport, staffActor } from "@/server/admin/access/audit";

const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVICE_UNAVAILABLE = 503;

/** Personal data: never kept by a browser or a proxy cache. */
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } as const;

const EXPORT_NOT_RECORDED_MESSAGE = "The export could not be recorded, so nothing was exported. Try again in a moment.";

/** "sotto-newsletter-2026-12-10.csv": the store and the UTC day of the export. */
function exportFileName(now: Date): string {
  return `${STORE.name.toLowerCase()}-newsletter-${now.toISOString().slice(0, 10)}.csv`;
}

/** A short plain-text answer instead of the file, with the same private headers. */
function textResponse(status: number, text: string): Response {
  return new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE_HEADERS } });
}

/**
 * GET /admin/newsletter/export (`routes.adminNewsletterExport()`): the subscriber list as a CSV file,
 * with the list page's search, filters and sort (`?q=&status=&source=&sort=&dir=`); the page and page
 * size do not apply.
 *
 * A bulk export of personal data, so every step comes before a byte of it is sent, in this order:
 * 1. `newsletter.export`, on the live session read. Anyone else (signed out, disabled, a customer,
 *    staff without it) gets a bare 404, the answer the admin pages give, so the export neither leaks
 *    the list nor admits it exists. (src/proxy.ts already answers most of them before this runs.)
 * 2. The actor's export budget (newsletterExportPerActor), so a stolen session cannot drain the list
 *    over and over. A refusal is a 429 with the budget's own words ("Too many exports. Try again
 *    later.", src/server/account/rate-limits.ts).
 * 3. The read, then the audit row (data.exported, with the row count and the filters). A row that
 *    cannot be written means no file: no personal data leaves without its record.
 * Reading the session is request data, so the handler runs per request and is never prerendered.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const staff = await authorizeRequest("newsletter.export");
  if (!staff) return textResponse(HTTP_NOT_FOUND, "Not found");

  const limited = await checkRateLimits([{ limit: "newsletterExportPerActor", subject: staff.user.id }]);
  if (limited) return textResponse(HTTP_TOO_MANY_REQUESTS, limited.error.message);

  const query = SUBSCRIBER_LIST.parse(Object.fromEntries(request.nextUrl.searchParams));
  const rows = await listNewsletterSubscribersForExport(query);
  try {
    await recordExport(staffActor(staff), { kind: "newsletter", rows: rows.length, filters: subscriberExportFilters(query) });
  } catch (error) {
    console.error("[admin] A newsletter export was refused: its audit row could not be written.", {
      actorId: staff.user.id,
      error,
    });
    return textResponse(HTTP_SERVICE_UNAVAILABLE, EXPORT_NOT_RECORDED_MESSAGE);
  }

  return new Response(formatSubscribersCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(new Date())}"`,
      ...PRIVATE_HEADERS,
    },
  });
}
