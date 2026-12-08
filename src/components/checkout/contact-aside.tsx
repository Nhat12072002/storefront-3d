import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import type { CheckoutCustomerDTO } from "@/types/order";

/**
 * Beside the contact heading: who is signed in, or a way to sign in for saved addresses (the sign-in
 * page brings the shopper back to checkout; the guest cart is merged into the account there).
 */
export function ContactAside({ customer }: { customer: CheckoutCustomerDTO | null }) {
  if (customer) {
    return <p className="type-label text-fg-muted">Signed in as {customer.firstName}</p>;
  }
  return (
    <p className="text-small text-fg-muted">
      Have an account? <TextLink href={routes.signIn(routes.checkout())}>Sign in</TextLink>
    </p>
  );
}
