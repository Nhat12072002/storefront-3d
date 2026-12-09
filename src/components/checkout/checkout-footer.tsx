import { Lock } from "lucide-react";
import Link from "next/link";

import { ICON_PROPS } from "@/components/ui/icon";
import { Container } from "@/components/ui/layout";
import { routes, type PolicySlug } from "@/config/routes";
import { STORE } from "@/config/store";

const POLICY_LINKS: ReadonlyArray<{ slug: PolicySlug; label: string }> = [
  { slug: "shipping", label: "Shipping" },
  { slug: "returns", label: "Returns" },
  { slug: "privacy", label: "Privacy" },
  { slug: "terms", label: "Terms of sale" },
];

/**
 * Footer of the checkout shell: the demo notice, where to write with a question and the policies a
 * shopper may want to read before paying. On phones it also carries the secure-checkout note that
 * the header only has room for from the md breakpoint.
 */
export function CheckoutFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <Container className="flex flex-col gap-6 py-8 md:flex-row md:items-start md:justify-between md:py-10">
        <div className="flex max-w-[52ch] flex-col gap-3">
          <p className="type-label flex items-center gap-2 text-fg-muted md:hidden">
            <Lock {...ICON_PROPS} className="size-3.5 text-accent" />
            Secure checkout
          </p>
          <p className="text-caption text-fg-muted">{STORE.demoNotice}</p>
          <p className="text-caption text-fg-muted">
            Questions about an order?{" "}
            <a
              href={`mailto:${STORE.supportEmail}`}
              className="text-accent underline decoration-current/35 underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current"
            >
              {STORE.supportEmail}
            </a>
          </p>
        </div>
        <nav aria-label="Store policies">
          <ul className="flex flex-wrap gap-x-6">
            {POLICY_LINKS.map((policy) => (
              <li key={policy.slug}>
                <Link
                  href={routes.policy(policy.slug)}
                  className="inline-flex min-h-11 items-center text-small text-fg-muted transition-colors duration-base hover:text-fg"
                >
                  {policy.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Container>
    </footer>
  );
}
