import { unstable_rethrow } from "next/navigation";

import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth";
import { getAdminNavCounts, type AdminNavCounts } from "@/server/admin";

import { AdminBrandMark } from "./admin-brand";
import { AdminChrome } from "./admin-chrome";
import type { AdminNavBadges } from "./admin-nav";
import { ADMIN_SECTIONS } from "./admin-sections";

/** True for the error a read gets when its render was abandoned before it finished. */
function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { name?: unknown }).name === "AbortError";
}

/**
 * The counts are a convenience: when they cannot be read the navigation still renders, without
 * them, and the failure is logged. Next's own interrupts (redirect, notFound) pass through, and an
 * abandoned render is not a failure: the development server ends a validation render of every
 * admin page while its reads are still out, and a visitor who leaves early does the same, so an
 * AbortError has nothing to report.
 */
async function readNavCounts(): Promise<AdminNavCounts | null> {
  try {
    return await getAdminNavCounts();
  } catch (error) {
    unstable_rethrow(error);
    if (!isAbortError(error)) console.error("[admin] navigation counts could not be read", error);
    return null;
  }
}

function toBadges(counts: AdminNavCounts | null): AdminNavBadges {
  if (!counts) return {};
  return {
    orders: { value: counts.ordersToFulfil, spoken: `${counts.ordersToFulfil} to fulfil` },
    reviews: { value: counts.reviewsPending, spoken: `${counts.reviewsPending} to moderate` },
    messages: { value: counts.newMessages, spoken: `${counts.newMessages} new` },
  };
}

/**
 * The gate of the admin shell. It awaits `requireAdmin()` before anything of the admin renders:
 * signed out, the visitor is sent to sign in (and back to /admin); signed in without the role, the
 * not-found screen replaces the whole admin layout, so no navigation reaches the document. Request
 * data: the layout renders it inside <Suspense> with AdminShellFallback. Pages still check the
 * admin themselves: a layout does not re-render on client navigation.
 */
export async function AdminShell() {
  const admin = await requireAdmin();
  const counts = await readNavCounts();
  return (
    <AdminChrome
      identity={{ name: `${admin.firstName} ${admin.lastName}`, email: admin.email }}
      badges={toBadges(counts)}
    />
  );
}

/**
 * The shell's place while the session is checked: the wordmark, then quiet bars where the
 * sections will be. Nothing in it names a section, so a refused visitor never sees the index.
 */
export function AdminShellFallback() {
  return (
    <>
      <div aria-hidden="true" className="sticky top-0 hidden h-dvh flex-col border-r border-line ground-surface lg:flex">
        <div className="flex h-17 shrink-0 items-center border-b border-line px-5">
          <AdminBrandMark />
        </div>
        <div className="flex flex-col py-4">
          {ADMIN_SECTIONS.map((section) => (
            <div key={section.key} className="grid min-h-11 grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-2 pr-4 pl-5">
              <Skeleton className="h-3 w-4" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="sticky top-0 z-sticky flex h-14 items-center justify-between gap-4 border-b border-line ground-stone px-5 sm:px-6 lg:hidden"
      >
        <AdminBrandMark />
        <Skeleton className="size-6" />
      </div>
    </>
  );
}
