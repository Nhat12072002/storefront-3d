import { Suspense } from "react";

import { AppearancePreview } from "@/components/appearance/appearance-preview";
import { CheckoutFooter } from "@/components/checkout/checkout-footer";
import { CheckoutHeader } from "@/components/checkout/checkout-header";
import { MainLandmark } from "@/components/ui/skip-link";

/**
 * Focused shell of /checkout and /checkout/success: wordmark, secure/demo note, the way back to the
 * cart and a quiet footer, without the store navigation. The root layout still wraps it with the app
 * providers (motion defaults, smooth scroll, toasts and their live regions). Like the store shell it
 * owns the one <main id="main">; the pages render inside it. An administrator's draft appearance
 * streams in under <Suspense> while they preview it, as in the store shell.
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
    </>
  );
}
