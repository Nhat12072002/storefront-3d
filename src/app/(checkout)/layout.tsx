import { CheckoutFooter } from "@/components/checkout/checkout-footer";
import { CheckoutHeader } from "@/components/checkout/checkout-header";

/**
 * Focused shell of /checkout and /checkout/success: wordmark, secure/demo note, the way back to the
 * cart and a quiet footer, without the store navigation. The root layout still wraps it with the app
 * providers (motion defaults, smooth scroll, toasts and their live regions).
 */
export default function CheckoutLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <CheckoutHeader />
      {children}
      <CheckoutFooter />
    </>
  );
}
