import { unstable_rethrow } from "next/navigation";

import { Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/lib/auth";
import { getAdminNavCounts, type AdminNavCounts } from "@/server/admin";

import { AdminBrandMark } from "./admin-brand";
import { AdminChrome } from "./admin-chrome";
import type { AdminNavBadge, AdminNavBadges } from "./admin-nav";
import { visibleAdminSections } from "./admin-sections";

/**
 * Bars the fallback draws where the index will be. Fixed, and not the number of sections: the
 * fallback is in the static shell every visitor gets, so it must not tell how many sections a role
 * opens, or that the admin has more than a refused visitor would see.
 */
const FALLBACK_BARS = 6;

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

/** A count the role may not see is null, and gets no badge at all, not even a zero. */
function toBadges(counts: AdminNavCounts | null): AdminNavBadges {
  if (!counts) return {};
  const badges: AdminNavBadges = {};
  const add = (key: keyof AdminNavBadges, value: number | null, spoken: (value: number) => string) => {
    if (value !== null) badges[key] = { value, spoken: spoken(value) } satisfies AdminNavBadge;
  };
  add("orders", counts.ordersToFulfil, (value) => `${value} to fulfil`);
  add("reviews", counts.reviewsPending, (value) => `${value} to moderate`);
  add("messages", counts.newMessages, (value) => `${value} new`);
  return badges;
}

/**
 * The gate of the admin shell. It awaits `requireStaff()` before anything of the admin renders:
 * signed out, the visitor is sent to sign in (and back to /admin); signed in without a staff role,
 * the not-found screen replaces the whole admin layout, so no navigation reaches the document. Staff
 * get the sections their role opens and the counts it may see, and the foot names the role. Request
 * data: the layout renders it inside <Suspense> with AdminShellFallback. Pages still check for
 * themselves: a layout does not re-render on client navigation, so after a role change a stale link
 * can lead to a 404, never to data.
 */
export async function AdminShell() {
  const { user, access } = await requireStaff();
  const counts = await readNavCounts();
  return (
    <AdminChrome
      identity={{ name: `${user.firstName} ${user.lastName}`, email: user.email, roleName: access.roleName }}
      sections={visibleAdminSections(access)}
      badges={toBadges(counts)}
    />
  );
}

/**
 * The shell's place while the session is checked: the wordmark, then a fixed number of quiet bars
 * where the sections will be. Nothing in it names or counts a section, so a refused visitor never
 * learns what the index holds.
 */
export function AdminShellFallback() {
  return (
    <>
      <div aria-hidden="true" className="sticky top-0 hidden h-dvh flex-col border-r border-line ground-surface lg:flex">
        <div className="flex h-17 shrink-0 items-center border-b border-line px-5">
          <AdminBrandMark />
        </div>
        <div className="flex flex-col py-4">
          {Array.from({ length: FALLBACK_BARS }, (_, index) => (
            <div key={index} className="grid min-h-11 grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-2 pr-4 pl-5">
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
