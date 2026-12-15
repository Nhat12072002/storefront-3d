import type { Metadata } from "next";
import { Suspense } from "react";

import { StaffNotFoundNote } from "@/components/admin/access/staff-not-found-note";
import { SheetRule } from "@/components/ui/sheet-rule";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";

export const metadata: Metadata = {
  title: "Not found",
};

/**
 * notFound() from an admin page renders here, inside the admin shell and its <main>: a record that
 * does not exist or was deleted, or a page the role may not open (a page checks its own permission
 * when the proxy could not). Both read the same, so a refusal tells nothing about what exists; the
 * staff note says that the role may be why. A visitor without a staff role never reaches it: the
 * shell's gate answers for the whole layout with the store's not-found screen.
 */
export default function AdminNotFound() {
  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <SheetRule items={[{ label: "Admin", href: routes.admin() }, { label: "Not found" }]} note="Error 404" />
      <div className="flex flex-col gap-4">
        <h1 className="text-title">This record is not in the admin.</h1>
        <p className="max-w-[56ch] text-body text-fg-muted">
          The link may be old, or the record was deleted. Look for it from its list.
        </p>
        <Suspense fallback={null}>
          <StaffNotFoundNote />
        </Suspense>
      </div>
      <TextLink href={routes.admin()} variant="standalone" className="self-start">
        Back to the overview
      </TextLink>
    </div>
  );
}
