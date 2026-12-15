import { Store } from "lucide-react";
import Link from "next/link";

import { SignOutButton } from "@/components/account/dashboard/sign-out-button";
import { ICON_PROPS } from "@/components/ui/icon";
import { Wordmark } from "@/components/ui/wordmark";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { cn } from "@/lib/utils";

/** The wordmark with the "Admin" label after a hairline. Decorative: the link around it is named. */
export function AdminBrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex min-h-11 items-center gap-3", className)}>
      <Wordmark isAssembling={false} className="text-title-sm" />
      <span className="h-4 w-px bg-line-strong" />
      <span className="type-label text-accent">Admin</span>
    </span>
  );
}

export interface AdminBrandProps {
  onNavigate?: () => void;
  className?: string;
}

/** The brand mark as the way to the overview. */
export function AdminBrand({ onNavigate, className }: AdminBrandProps) {
  return (
    <Link
      href={routes.admin()}
      onClick={onNavigate}
      aria-label={`${STORE.name} admin, overview`}
      className={cn("inline-flex rounded-xs", className)}
    >
      <AdminBrandMark />
    </Link>
  );
}

/** Who is signed in to the admin: the name and email the session belongs to, and the role they hold. */
export interface AdminIdentity {
  name: string;
  email: string;
  /** The staff role's name ("Support"): the role, never what it holds. */
  roleName: string;
}

const FOOT_LINK_CLASSES =
  "inline-flex min-h-11 items-center gap-2.5 text-small font-medium whitespace-nowrap text-fg-muted transition-colors duration-base hover:text-fg";

export interface AdminShellFootProps {
  identity: AdminIdentity;
  onNavigate?: () => void;
  className?: string;
}

/**
 * The foot of the navigation: who is signed in and with which role ("Lan Tran · Support"), the way
 * back to the store, and sign out. The role is named here because it decides what the index above
 * lists: someone missing a section can see why.
 */
export function AdminShellFoot({ identity, onNavigate, className }: AdminShellFootProps) {
  const line = `${identity.name} · ${identity.roleName}`;
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="type-label text-fg-muted">Signed in as</p>
        <p className="truncate text-small font-medium text-fg" title={line}>
          {identity.name}
          <span className="font-normal text-fg-muted"> · {identity.roleName}</span>
        </p>
        <p className="truncate text-caption text-fg-muted" title={identity.email}>
          {identity.email}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-6">
        <Link href={routes.home()} onClick={onNavigate} className={FOOT_LINK_CLASSES}>
          <Store {...ICON_PROPS} className="size-4" />
          <span>View store</span>
        </Link>
        <SignOutButton />
      </div>
    </div>
  );
}
