import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/kit";
import { SettingsIndex, SettingsIndexSkeleton } from "@/components/admin/settings/settings-index";

export const metadata: Metadata = {
  title: "Settings",
};

/**
 * The store's settings, one card per page the staff member may open (`appearance.view`,
 * `seasons.view`). The header is static and the same for everyone who may open the index; which
 * cards show, and so their numbers, depend on the role, so the cards render under <Suspense> with
 * the session, and what each is set to now streams in under its own.
 */
export default function AdminSettingsPage() {
  return (
    <>
      <AdminPageHeader section="settings" title="Settings" lead="How the store looks and behaves for every visitor." />
      <Suspense fallback={<SettingsIndexSkeleton />}>
        <SettingsIndex />
      </Suspense>
    </>
  );
}
