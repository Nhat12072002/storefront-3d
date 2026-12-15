import { UserRound } from "lucide-react";
import Link from "next/link";

import { ReloadOnRestore } from "@/components/account/reload-on-restore";
import { ICON_PROPS } from "@/components/ui/icon";
import type { NavLink } from "@/config/navigation";
import { routes } from "@/config/routes";
import { getCurrentUser, isCurrentUserStaff } from "@/lib/auth";
import { cn } from "@/lib/utils";

import { HEADER_ACTION_CLASSES } from "./header-styles";
import { MenuLinkList } from "./menu-parts";

const ADMIN_MENU_LINKS: readonly NavLink[] = [{ label: "Admin", href: routes.admin() }];

/** Header account action while the session streams in: the sign-in link, the same size. */
export function AccountLinkFallback() {
  return (
    <Link href={routes.signIn()} className={HEADER_ACTION_CLASSES} aria-label="Sign in">
      <UserRound {...ICON_PROPS} className="size-5" />
    </Link>
  );
}

/**
 * The account action of the header: "Sign in" for visitors, the first name for customers. Active
 * staff of any role also get the way into the admin, labelled like the admin's own wordmark; nobody
 * else ever sees it. Both reads share the session's one cached lookup. Reads the session (request
 * data), so the store layout renders it inside <Suspense>. While someone is signed in it also arms
 * ReloadOnRestore: every store page then holds their name and lists, and a copy the browser restores
 * after they sign out must not show them.
 */
export async function AccountLink() {
  const [user, isStaff] = await Promise.all([getCurrentUser(), isCurrentUserStaff()]);
  if (!user) return <AccountLinkFallback />;

  return (
    <>
      <ReloadOnRestore />
      {isStaff ? (
        <Link href={routes.admin()} className={cn(HEADER_ACTION_CLASSES, "type-label text-accent")}>
          Admin
        </Link>
      ) : null}
      <Link href={routes.account()} className={HEADER_ACTION_CLASSES} aria-label={`Account of ${user.firstName}`}>
        <UserRound {...ICON_PROPS} className="size-5" />
        <span aria-hidden="true" className="hidden max-w-24 truncate text-small xl:inline">
          {user.firstName}
        </span>
      </Link>
    </>
  );
}

/**
 * The admin's way in on phones and tablets, under the account links of the navigation sheet (the
 * header keeps its account action for wider screens). Renders nothing for anyone but active staff.
 * Reads the session, so the store layout renders it inside <Suspense>.
 */
export async function AdminMenuLink() {
  if (!(await isCurrentUserStaff())) return null;
  return <MenuLinkList links={ADMIN_MENU_LINKS} />;
}
