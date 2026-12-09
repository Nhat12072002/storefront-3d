import { Container, Section } from "@/components/ui/layout";
import { SheetRule } from "@/components/ui/sheet-rule";
import { routes } from "@/config/routes";

import { NotFoundSheet } from "../not-found";

/**
 * notFound() from a store page (an unknown product, category, collection or policy, an order that is
 * not the customer's): the 404 sheet in place of the page, inside the store shell. The header and
 * footer stay, and the shell's <main> holds it, so it adds no landmark and no second wordmark. Unknown
 * URLs still get the root not-found.tsx, which stands alone.
 */
export default function StoreNotFound() {
  return (
    <Section as="div" spacing="none" className="pt-4 pb-section md:pt-6">
      <Container>
        <SheetRule
          items={[{ label: "Home", href: routes.home() }, { label: "Page not found" }]}
          note="Sheet — Not found"
          className="mb-10 md:mb-14"
        />
        <NotFoundSheet />
      </Container>
    </Section>
  );
}
