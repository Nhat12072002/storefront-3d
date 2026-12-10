import type { NextRequest } from "next/server";

import { STORE } from "@/config/store";
import { Role } from "@/generated/prisma/enums";
import { getCurrentUser } from "@/lib/auth";
import { SUBSCRIBER_LIST } from "@/lib/validation/admin/engagement";
import { formatSubscribersCsv, listNewsletterSubscribersForExport } from "@/server/admin";

const HTTP_NOT_FOUND = 404;

/** Personal data: never kept by a browser or a proxy cache. */
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } as const;

/** "sotto-newsletter-2026-12-10.csv": the store and the UTC day of the export. */
function exportFileName(now: Date): string {
  return `${STORE.name.toLowerCase()}-newsletter-${now.toISOString().slice(0, 10)}.csv`;
}

/**
 * GET /admin/newsletter/export (`routes.adminNewsletterExport()`): the subscriber list as a CSV file,
 * with the list page's search, filters and sort (`?q=&status=&source=&sort=&dir=`); the page and page
 * size do not apply.
 *
 * The handler checks the admin itself. A customer and a visitor without a session both get a bare
 * 404, the answer the admin pages give them, so the export neither leaks the list nor admits it exists.
 * (A visitor with no session cookie at all is sent to sign in by src/proxy.ts before reaching here.)
 * Reading the session is request data, so the handler runs per request and is never prerendered.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const user = await getCurrentUser();
  if (user?.role !== Role.ADMIN) {
    return new Response("Not found", {
      status: HTTP_NOT_FOUND,
      headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE_HEADERS },
    });
  }

  const query = SUBSCRIBER_LIST.parse(Object.fromEntries(request.nextUrl.searchParams));
  const rows = await listNewsletterSubscribersForExport(query);
  return new Response(formatSubscribersCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(new Date())}"`,
      ...PRIVATE_HEADERS,
    },
  });
}
