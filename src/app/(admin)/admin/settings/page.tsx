import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/kit";
import { AppearanceState, SeasonsState, SettingsCard, SettingsStateSkeleton } from "@/components/admin/settings/settings-index";
import { routes } from "@/config/routes";

export const metadata: Metadata = {
  title: "Settings",
};

/**
 * The store's settings, one card per page. The cards are static; what each is set to now reads the
 * session and the database, so it streams in under its own <Suspense> and checks the admin there.
 */
export default function AdminSettingsPage() {
  return (
    <>
      <AdminPageHeader section="settings" title="Settings" lead="How the store looks and behaves for every visitor." />
      <ul className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
        <SettingsCard
          href={routes.adminAppearance()}
          number="01"
          title="Appearance"
          description="Templates, colours, type, corners, spacing, motion and the 3D stage, with a live preview and contrast checks."
          state={
            <Suspense fallback={<SettingsStateSkeleton />}>
              <AppearanceState />
            </Suspense>
          }
        />
        <SettingsCard
          href={routes.adminSeasons()}
          number="02"
          title="Seasonal effects"
          description="Tết, Trung Thu, Christmas and the other holidays: an effect drawn in the store's line, a ribbon and the season's accent, each on its own schedule."
          state={
            <Suspense fallback={<SettingsStateSkeleton />}>
              <SeasonsState />
            </Suspense>
          }
        />
      </ul>
    </>
  );
}
