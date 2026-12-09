import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";

/**
 * Who is signed in, at the head of the account column: name and sign-in email. Reads the session
 * (request data), so the layout renders it inside <Suspense>. Without a session it renders nothing:
 * the page itself sends the visitor to sign in, with the way back to the page they asked for.
 */
export async function AccountIdentity() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className="type-label text-fg-muted">Signed in as</p>
      <p className="truncate text-title-sm">
        {user.firstName} {user.lastName}
      </p>
      <p className="truncate text-small text-fg-muted" title={user.email}>
        {user.email}
      </p>
    </div>
  );
}

/** Holds the identity's place while the session streams in. The page's own placeholder speaks for both. */
export function AccountIdentitySkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5">
      <Skeleton className="h-3 w-20" />
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-4 w-48" />
    </div>
  );
}
