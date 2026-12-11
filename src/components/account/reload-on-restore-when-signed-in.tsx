import { getCurrentUser } from "@/lib/auth";

import { ReloadOnRestore } from "./reload-on-restore";

/**
 * ReloadOnRestore for a signed-in visitor only, on pages open to guests too, such as checkout: a
 * guest's copy holds nothing of an account, so it keeps the back/forward cache. Reads the session
 * (request data), so it renders inside <Suspense>.
 */
export async function ReloadOnRestoreWhenSignedIn() {
  const user = await getCurrentUser();
  return user ? <ReloadOnRestore /> : null;
}
