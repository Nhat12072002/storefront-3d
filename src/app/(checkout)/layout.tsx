import { Suspense } from "react";

import { ReloadOnRestoreWhenSignedIn } from "@/components/account/reload-on-restore-when-signed-in";
import { AppearancePreview } from "@/components/appearance/appearance-preview";
import { CheckoutFooter } from "@/components/checkout/checkout-footer";
import { CheckoutHeader } from "@/components/checkout/checkout-header";
import { FocusedSeason } from "@/components/seasons/focused-season";
import { MainLandmark } from "@/components/ui/skip-link";

/**
 * Focused shell of /checkout and /checkout/success: wordmark, secure/demo note, the way back to the
 * cart and a quiet footer, without the store navigation. The root layout still wraps it with the app
 * providers (motion defaults, smooth scroll, toasts and their live regions). Like the store shell it
 * owns the one <main id="main">; the pages render inside it. An administrator's draft appearance
 * streams in under <Suspense> while they preview it, as in the store shell. A season's effect
 * shows here only when the admin opted checkout in (FocusedSeason), read at request time. A signed-in
 * customer's checkout holds their addresses and orders, so a copy the browser restores from its
 * back/forward cache is reloaded (ReloadOnRestoreWhenSignedIn); a guest's keeps the cache.
 */
export default function CheckoutLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <CheckoutHeader />
      <MainLandmark className="flex-1">{children}</MainLandmark>
      <CheckoutFooter />
      <Suspense fallback={null}>
        <AppearancePreview />
      </Suspense>
      <Suspense fallback={null}>
        <FocusedSeason previews />
      </Suspense>
      <Suspense fallback={null}>
        <ReloadOnRestoreWhenSignedIn />
      </Suspense>
    </>
  );
}
