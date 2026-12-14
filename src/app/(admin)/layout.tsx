import type { Metadata, Viewport } from "next";
import { Suspense } from "react";

import { ReloadOnRestore } from "@/components/account/reload-on-restore";
import { AdminArea, ADMIN_AREA_SCRIPT } from "@/components/admin/shell/admin-area";
import { AdminShell, AdminShellFallback } from "@/components/admin/shell/admin-shell";
import { FocusedSeason } from "@/components/seasons/focused-season";
import { DEFAULT_APPEARANCE } from "@/domain/appearance";
import { MainLandmark } from "@/components/ui/skip-link";
import { STORE } from "@/config/store";

export const metadata: Metadata = {
  title: { template: `%s - Admin - ${STORE.name}`, default: "Admin" },
  robots: { index: false, follow: false },
};

/** The admin keeps the shipped design (AdminArea), browser chrome included. */
export const viewport: Viewport = {
  themeColor: DEFAULT_APPEARANCE.colors.stone,
  colorScheme: DEFAULT_APPEARANCE.mode,
};

/**
 * The admin's own shell, under the root layout (fonts, skip link, toasts) and without the store's
 * header, footer, cart or overlays. From lg the navigation column sits beside the page; below lg a
 * top bar opens it in a drawer. The navigation is gated: it renders only once `requireStaff()` has
 * passed (AdminShell, under <Suspense>), and then lists only the sections the role opens, with the
 * role's name in its foot; the static shell holds nothing but the wordmark, unlabeled bars and the
 * page's own static parts. This layout renders the document's one <main>; pages never add another.
 * Every page and action still checks its own permission. The admin never takes the store's saved
 * appearance (AdminArea says why), nor a season's accent or ribbon; a season's effect shows here
 * only when the admin opted it in (FocusedSeason). A copy that the browser restores from its
 * back/forward cache is reloaded (ReloadOnRestore): after signing out, Back must not show the admin.
 */
export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex-1 lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <script dangerouslySetInnerHTML={{ __html: ADMIN_AREA_SCRIPT }} />
      <AdminArea />
      <ReloadOnRestore />
      <Suspense fallback={<AdminShellFallback />}>
        <AdminShell />
      </Suspense>
      <MainLandmark className="min-w-0 px-5 pt-4 pb-16 sm:px-6 lg:px-10 lg:pt-6 lg:pb-20 xl:px-12">
        <div className="mx-auto w-full max-w-page">{children}</div>
      </MainLandmark>
      <Suspense fallback={null}>
        <FocusedSeason previews={false} />
      </Suspense>
    </div>
  );
}
