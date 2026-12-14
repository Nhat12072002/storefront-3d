"use client";

import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Drawer } from "@/components/ui/drawer";
import { ICON_PROPS } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";

import { AdminBrand, AdminShellFoot, type AdminIdentity } from "./admin-brand";
import { AdminNavList, type AdminNavBadges } from "./admin-nav";
import { findAdminSection, type AdminSectionKey } from "./admin-sections";

/** Name of the navigation landmark. The column and the drawer never show at once, so one name serves both. */
const NAV_LABEL = "Admin";

/**
 * What the shell hands the browser: who is signed in, the section keys the role opens and the counts
 * it may see. Never the role's permissions: those stay on the server.
 */
export interface AdminChromeProps {
  identity: AdminIdentity;
  sections: readonly AdminSectionKey[];
  badges: AdminNavBadges;
}

/**
 * Below lg: a top bar with the wordmark, the section in view and a menu button that opens the
 * navigation in a drawer from the left. The drawer is open only for the path it was opened on, so
 * following a link (or Back) closes it without an effect; a <dialog> still open when the admin is
 * left for the store (its layout stays mounted in a hidden Activity) is closed on hide, so it
 * never keeps the store inert.
 */
function AdminTopBar({ identity, sections, badges }: AdminChromeProps) {
  const pathname = usePathname();
  const hostRef = useRef<HTMLElement>(null);
  const [openOnPath, setOpenOnPath] = useState<string | null>(null);
  const isOpen = openOnPath === pathname;
  const section = findAdminSection(pathname);
  const close = () => setOpenOnPath(null);

  useEffect(() => {
    const host = hostRef.current;
    return () => {
      host?.querySelectorAll("dialog").forEach((dialog) => {
        if (dialog.open) dialog.close();
      });
    };
  }, []);

  return (
    <header
      ref={hostRef}
      className="sticky top-0 z-sticky flex h-14 items-center justify-between gap-4 border-b border-line ground-stone px-5 sm:px-6 lg:hidden"
    >
      <AdminBrand />
      <div className="flex min-w-0 items-center gap-3">
        {section ? (
          <p className="truncate type-label text-fg-muted">
            <span className="type-figure text-fg">{section.number}</span> {section.label}
          </p>
        ) : null}
        <IconButton
          label="Open the admin menu"
          icon={<Menu {...ICON_PROPS} className="size-5" />}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => setOpenOnPath(pathname)}
          className="-mr-2.5"
        />
      </div>
      <Drawer
        open={isOpen}
        onOpenChange={(open) => setOpenOnPath(open ? pathname : null)}
        side="left"
        title="Admin menu"
        footer={<AdminShellFoot identity={identity} onNavigate={close} />}
      >
        <nav aria-label={NAV_LABEL} className="-mx-6 -my-6 py-3">
          <AdminNavList pathname={pathname} sections={sections} badges={badges} onNavigate={close} />
        </nav>
      </Drawer>
    </header>
  );
}

/**
 * From lg: the navigation column on the surface ground, ruled off from the page on its right. The
 * wordmark sits in a 68 px band whose rule lines up with the sheet rule at the top of every page.
 */
function AdminSidebar({ identity, sections, badges }: AdminChromeProps) {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 hidden h-dvh flex-col border-r border-line ground-surface lg:flex">
      <div className="flex h-17 shrink-0 items-center border-b border-line px-5">
        <AdminBrand />
      </div>
      <nav aria-label={NAV_LABEL} data-lenis-prevent="" className="min-h-0 flex-1 overflow-y-auto py-4">
        <AdminNavList pathname={pathname} sections={sections} badges={badges} />
      </nav>
      <AdminShellFoot identity={identity} className="shrink-0 border-t border-line px-5 pt-5 pb-3" />
    </header>
  );
}

/** The admin's navigation at every width. Reads the path: render it inside <Suspense>. */
export function AdminChrome(props: AdminChromeProps) {
  return (
    <>
      <AdminSidebar {...props} />
      <AdminTopBar {...props} />
    </>
  );
}
