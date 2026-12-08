import type { Metadata } from "next";
import Link from "next/link";

import { ButtonLink } from "@/components/ui/button-link";
import { DimensionLine } from "@/components/ui/dimension-line";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";
import { TextLink } from "@/components/ui/text-link";
import { Wordmark } from "@/components/ui/wordmark";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";

export const metadata: Metadata = {
  title: "Page not found",
};

/**
 * Not-found screen for unknown URLs and notFound() calls. It ships with every route, so it stays
 * light: no catalog reads, only links back into the store.
 */
export default function NotFound() {
  return (
    <main id={MAIN_CONTENT_ID} className="ground-stone flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-page flex-1 flex-col px-margin py-8">
        <Link href={routes.home()} aria-label={`${STORE.name}, home`} className="self-start rounded-xs">
          <Wordmark isAssembling={false} className="text-title-sm" />
        </Link>
        <div className="flex flex-1 flex-col justify-center gap-10 py-section-sm">
          <p className="type-label text-accent">Error 404</p>
          <h1 className="max-w-[12ch] text-display">This page is not on the shelf.</h1>
          <DimensionLine label="Nothing measured here" tone="muted" className="w-full max-w-xl" />
          <p className="max-w-[48ch] text-lead text-fg-muted">
            The link may be old, or the product may have left the range. The shop and the search will take you to
            everything we carry.
          </p>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <ButtonLink href={routes.shop()}>Browse the shop</ButtonLink>
            <TextLink href={routes.search()} variant="standalone">
              Search the store
            </TextLink>
            <TextLink href={routes.home()} variant="quiet">
              Home
            </TextLink>
          </div>
        </div>
      </div>
    </main>
  );
}
