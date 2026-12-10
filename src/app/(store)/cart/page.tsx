import type { Metadata } from "next";

import { CartView } from "@/components/cart/cart-view";
import { PageTransition } from "@/components/motion/page-transition";
import { BestSellersSection } from "@/components/home/rails/home-rails";
import { Container, Section } from "@/components/ui/layout";
import { SheetRule } from "@/components/ui/sheet-rule";
import { routes } from "@/config/routes";

export const metadata: Metadata = {
  title: "Cart",
  robots: { index: false, follow: true },
};

/** The cart: its lines and summary, then the best sellers to keep browsing. */
export default function CartPage() {
  return (
    <PageTransition>
      <Section spacing="none" aria-labelledby="cart-title" className="pt-4 pb-section-sm md:pt-6">
        <Container>
          <SheetRule
            items={[{ label: "Home", href: routes.home() }, { label: "Cart" }]}
            note="Sheet — Cart"
            className="mb-10 md:mb-14"
          />
          <CartView />
        </Container>
      </Section>
      <BestSellersSection index={1} />
    </PageTransition>
  );
}
