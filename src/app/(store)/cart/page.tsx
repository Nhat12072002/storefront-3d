import type { Metadata } from "next";

import { CartView } from "@/components/cart/cart-view";
import { PageTransition } from "@/components/motion/page-transition";
import { BestSellersSection } from "@/components/home/rails/home-rails";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Section } from "@/components/ui/layout";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";
import { routes } from "@/config/routes";

export const metadata: Metadata = {
  title: "Cart",
  robots: { index: false, follow: true },
};

/** The cart: its lines and summary, then the best sellers to keep browsing. */
export default function CartPage() {
  return (
    <PageTransition>
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <Section spacing="none" aria-labelledby="cart-title" className="pt-4 pb-section-sm md:pt-6">
          <Container>
            <div className="mb-10 flex min-h-11 items-center justify-between gap-6 border-b border-line md:mb-14">
              <Breadcrumbs items={[{ label: "Home", href: routes.home() }, { label: "Cart" }]} />
              <p className="hidden shrink-0 type-label text-fg-muted sm:block">Sheet — Cart</p>
            </div>
            <CartView />
          </Container>
        </Section>
        <BestSellersSection index={1} />
      </main>
    </PageTransition>
  );
}
