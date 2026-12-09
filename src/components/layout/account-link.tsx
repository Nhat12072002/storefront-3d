import { UserRound } from "lucide-react";
import Link from "next/link";

import { ICON_PROPS } from "@/components/ui/icon";
import { routes } from "@/config/routes";
import { getCurrentUser } from "@/lib/auth";

import { HEADER_ACTION_CLASSES } from "./header-styles";

/** Header account action while the session streams in: the sign-in link, the same size. */
export function AccountLinkFallback() {
  return (
    <Link href={routes.signIn()} className={HEADER_ACTION_CLASSES} aria-label="Sign in">
      <UserRound {...ICON_PROPS} className="size-5" />
    </Link>
  );
}

/**
 * The account action of the header: "Sign in" for visitors, the first name for customers. Reads the
 * session (request data), so the store layout renders it inside <Suspense>.
 */
export async function AccountLink() {
  const user = await getCurrentUser();
  if (!user) return <AccountLinkFallback />;

  return (
    <Link href={routes.account()} className={HEADER_ACTION_CLASSES} aria-label={`Account of ${user.firstName}`}>
      <UserRound {...ICON_PROPS} className="size-5" />
      <span aria-hidden="true" className="hidden max-w-24 truncate text-small xl:inline">
        {user.firstName}
      </span>
    </Link>
  );
}
