import type { Metadata } from "next";

import { SheetRule } from "@/components/ui/sheet-rule";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";

export const metadata: Metadata = {
  title: "Not found",
};

/**
 * notFound() from an admin page (a record that does not exist or was deleted) renders here, inside
 * the admin shell and its <main>. A visitor without the admin role never reaches it: the shell's
 * gate answers for the whole layout with the store's not-found screen.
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
      </div>
      <TextLink href={routes.admin()} variant="standalone" className="self-start">
        Back to the overview
      </TextLink>
    </div>
  );
}
