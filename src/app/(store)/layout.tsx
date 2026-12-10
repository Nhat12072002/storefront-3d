import { Suspense } from "react";

import { AppearancePreview } from "@/components/appearance/appearance-preview";
import { CartHydrator, WishlistHydrator } from "@/components/commerce";
import { AccountLink, AccountLinkFallback, AdminMenuLink } from "@/components/layout/account-link";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { CartDrawer } from "@/components/layout/cart-drawer";
import { MobileNav } from "@/components/layout/mobile-nav";
import { getNavigationData } from "@/components/layout/navigation-data";
import { RouteChangeEffects } from "@/components/layout/route-change-effects";
import { SearchOverlay } from "@/components/layout/search-overlay";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SeasonScript } from "@/components/seasons/season-script";
import { SeasonStage } from "@/components/seasons/season-stage";
import { MainLandmark } from "@/components/ui/skip-link";
import { getStoreSeason } from "@/server/seasons";

/**
 * The storefront shell: announcement bar, sticky header with the mega menu, the page, the footer, and
 * the overlays (cart drawer, search, mobile menu). Navigation data is a cached catalog read, so the
 * shell stays static; the session, cart and wishlist stream in under <Suspense>, and so does an
 * administrator's draft appearance while they preview it (AppearancePreview).
 *
 * The season that shows today is a cached read too (it follows the date, so it revalidates hourly
 * like the store's pages): its script and accent open the shell, the announcement bar carries its
 * ribbon, and SeasonStage draws its effect once the page has loaded.
 *
 * The shell owns the one <main id="main"> (MainLandmark) and every page renders inside it. Pages,
 * the account layout, error.tsx and not-found.tsx never add their own: Next keeps pages the visitor
 * left mounted in a hidden <Activity>, so a landmark per page would stack up under one id.
 */
export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const [navigation, season] = await Promise.all([getNavigationData(), getStoreSeason()]);

  return (
    <>
      {season ? <SeasonScript season={season} /> : null}
      <AnnouncementBar season={season} />
      <SiteHeader
        navigation={navigation}
        accountSlot={
          <Suspense fallback={<AccountLinkFallback />}>
            <AccountLink />
          </Suspense>
        }
      />
      <MainLandmark className="flex-1">{children}</MainLandmark>
      <SiteFooter categories={navigation.categories} />

      <CartDrawer />
      <SearchOverlay popularProducts={navigation.popularProducts} />
      <MobileNav
        navigation={navigation}
        adminLinkSlot={
          <Suspense fallback={null}>
            <AdminMenuLink />
          </Suspense>
        }
      />
      <Suspense fallback={null}>
        <CartHydrator />
      </Suspense>
      <Suspense fallback={null}>
        <WishlistHydrator />
      </Suspense>
      <Suspense fallback={null}>
        <RouteChangeEffects />
      </Suspense>
      <Suspense fallback={null}>
        <AppearancePreview />
      </Suspense>
      <Suspense fallback={null}>
        <SeasonStage live={season} scope="store" previews />
      </Suspense>
    </>
  );
}
