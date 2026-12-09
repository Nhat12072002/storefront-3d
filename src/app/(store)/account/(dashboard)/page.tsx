import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountOverview, AccountOverviewSkeleton } from "@/components/account/dashboard/account-overview";
import { PageTransition } from "@/components/motion/page-transition";
import { routes } from "@/config/routes";
import { requireUser } from "@/lib/auth";
import { getAccountProfile, getAddressBook } from "@/server/account";
import { getOrderHistory } from "@/server/orders";
import { getWishlist } from "@/server/wishlist";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: true },
};

/**
 * Reads the account (request data) under the page's Suspense. The session is checked first, so a
 * visitor without one is sent to sign in and back here rather than to the page of the first read.
 */
async function OverviewContent() {
  await requireUser(routes.account());
  const [history, addresses, profile, wishlist] = await Promise.all([
    getOrderHistory(1),
    getAddressBook(routes.account()),
    getAccountProfile(routes.account()),
    getWishlist(),
  ]);
  return (
    <AccountOverview
      history={history}
      addresses={addresses}
      profile={profile}
      savedCount={wishlist.items.length}
    />
  );
}

/** The account overview: greeting, figures, recent orders, default address, profile and shortcuts. */
export default function AccountOverviewPage() {
  return (
    <PageTransition>
      <Suspense fallback={<AccountOverviewSkeleton />}>
        <OverviewContent />
      </Suspense>
    </PageTransition>
  );
}
