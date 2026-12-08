import { cacheLife } from "next/cache";
import Link from "next/link";

import { DimensionLine } from "@/components/ui/dimension-line";
import { ACCOUNT_LINKS, HELP_LINKS, LEGAL_LINKS, SHOP_SHORTCUTS, STUDIO_LINKS, type NavLink } from "@/config/navigation";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";

import type { NavCategory } from "./navigation-types";
import { NewsletterForm } from "./newsletter-form";

/** The year for the copyright line: cached, because reading the clock while prerendering is an error. */
async function getCopyrightYear(): Promise<number> {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

function FooterColumn({ title, links }: { title: string; links: readonly NavLink[] }) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="type-label text-fg-muted">{title}</h2>
      <ul className="flex flex-col">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="inline-flex min-h-10 items-center text-small text-fg transition-colors duration-base hover:text-accent">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The footer on ink: the newsletter, the link columns, the wordmark drawn large with a dimension line
 * under it, and the demo notice. A Server Component; only the newsletter form is interactive.
 */
export async function SiteFooter({ categories }: { categories: NavCategory[] }) {
  const year = await getCopyrightYear();
  const shopLinks: NavLink[] = [
    ...categories.map((category) => ({ label: category.name, href: routes.category(category.slug) })),
    ...SHOP_SHORTCUTS.slice(1),
  ];

  return (
    <footer className="ground-ink mt-auto">
      <div className="mx-auto w-full max-w-page px-margin pt-section-sm pb-10">
        <div className="grid grid-cols-4 gap-x-gutter gap-y-14 md:grid-cols-8 lg:grid-cols-12">
          <div className="col-span-4 flex flex-col gap-8 md:col-span-8 lg:col-span-5">
            <p className="type-label text-accent">Newsletter</p>
            <h2 className="max-w-[14ch] text-headline">Notes from the listening room.</h2>
            <p className="max-w-[44ch] text-small text-fg-muted">
              New makers, restocks and what we are listening to. Written by the studio in {STORE.studio.city}.
            </p>
            <NewsletterForm source="footer" />
          </div>
          <nav aria-label="Footer" className="col-span-4 grid grid-cols-2 gap-x-gutter gap-y-10 md:col-span-8 md:grid-cols-4 lg:col-span-6 lg:col-start-7">
            <FooterColumn title="Shop" links={shopLinks} />
            <FooterColumn title="Help" links={HELP_LINKS} />
            <FooterColumn title="Studio" links={STUDIO_LINKS} />
            <FooterColumn title="Account" links={ACCOUNT_LINKS} />
          </nav>
        </div>

        <div className="mt-section-sm flex flex-col gap-4">
          <Link
            href={routes.home()}
            aria-label={`${STORE.name}, home`}
            className="flex w-full justify-between rounded-xs text-display-xl leading-[0.8] font-medium uppercase"
          >
            {Array.from(STORE.name).map((letter, index) => (
              <span key={`${letter}-${index}`} aria-hidden="true">
                {letter}
              </span>
            ))}
          </Link>
          <DimensionLine
            label={`${STORE.studio.district}, ${STORE.studio.city}`}
            description="Where every product is listened to before it is sold"
            tone="accent"
            className="w-full"
          />
        </div>

        <div className="mt-12 flex flex-col gap-6 border-t border-line pt-6 text-caption text-fg-muted lg:flex-row lg:items-start lg:justify-between">
          <p className="max-w-[60ch]">{STORE.demoNotice}</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <a href={`mailto:${STORE.supportEmail}`} className="inline-flex min-h-10 items-center hover:text-fg">
              {STORE.supportEmail}
            </a>
            {LEGAL_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="inline-flex min-h-10 items-center hover:text-fg">
                {link.label}
              </Link>
            ))}
            <span className="type-figure">
              © {year} {STORE.legalName}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
