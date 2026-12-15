import type { Metadata } from "next";
import { Suspense } from "react";

import { AppearanceSheet, AppearanceSheetSkeleton } from "@/components/admin/appearance/appearance-sheet";
import { AdminPageHeader } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Appearance",
};

/**
 * The store's appearance: templates, the basics and every design token, with a live preview, the
 * contrast check, a preview on the real store, import and export, and the history of saves. The
 * header is static and worded for anyone who may open the page; the editor reads the session and
 * the database under <Suspense> (`appearance.view`), and is view only without `appearance.edit`.
 */
export default function AdminAppearancePage() {
  return (
    <>
      <AdminPageHeader
        section="settings"
        crumbs={[{ label: "Appearance" }]}
        title="Appearance"
        lead={
          <>
            How the store looks, from a complete template down to a single token. Changes show in the preview at once
            and reach the store once saved. The admin keeps its own design, so these tools always stay readable.
          </>
        }
      />
      <Suspense fallback={<AppearanceSheetSkeleton />}>
        <AppearanceSheet />
      </Suspense>
    </>
  );
}

