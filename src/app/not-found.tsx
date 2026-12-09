import type { Metadata } from "next";
import Link from "next/link";

import { ButtonLink } from "@/components/ui/button-link";
import { DimensionLine } from "@/components/ui/dimension-line";
import { MainLandmark } from "@/components/ui/skip-link";
import { TextLink } from "@/components/ui/text-link";
import { Wordmark } from "@/components/ui/wordmark";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Page not found",
};

/**
 * The 404 sheet: what happened and the ways back into the store. Shared with the store's
 * not-found.tsx, which shows it inside the store shell.
 */
export function NotFoundSheet({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-10", className)}>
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
  );
}

/**
 * Not-found screen for unknown URLs. Next renders it under the root layout alone, without a route
 * group's shell, so it brings its own wordmark and the document's <main>. notFound() from a store
 * page lands on (store)/not-found.tsx instead, inside the store shell and its <main>. It ships with
 * every route, so it stays light: no catalog reads, only links back into the store.
 */
export default function NotFound() {
  return (
    <MainLandmark className="ground-stone flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-page flex-1 flex-col px-margin py-8">
        <Link href={routes.home()} aria-label={`${STORE.name}, home`} className="self-start rounded-xs">
          <Wordmark isAssembling={false} className="text-title-sm" />
        </Link>
        <NotFoundSheet className="flex-1 justify-center py-section-sm" />
      </div>
    </MainLandmark>
  );
}
