import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/kit";
import { SeasonsSheet, SeasonsSheetSkeleton } from "@/components/admin/seasons/seasons-sheet";

export const metadata: Metadata = {
  title: "Seasonal effects",
};

/**
 * The store's seasons: what shows today, the year ahead, a date to check, and each holiday's
 * schedule, pages, effect, ribbon and accent, with a preview on the store. The header is static
 * and worded for anyone who may open the page; the editor reads the session and the database under
 * <Suspense> (`seasons.view`), and is view only without `seasons.edit`.
 */
export default function AdminSeasonsPage() {
  return (
    <>
      <AdminPageHeader
        section="settings"
        crumbs={[{ label: "Seasonal effects" }]}
        title="Seasonal effects"
        lead={
          <>
            Dress the store for the holidays: a light effect drawn in the store&apos;s line, a ribbon in the announcement
            bar and, for a few weeks, the season&apos;s accent. Each season follows its holiday every year, Tết and Trung
            Thu by the lunar calendar. Visitors can switch the effect off, and it never moves for those who reduce motion.
          </>
        }
      />
      <Suspense fallback={<SeasonsSheetSkeleton />}>
        <SeasonsSheet />
      </Suspense>
    </>
  );
}
