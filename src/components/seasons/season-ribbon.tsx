"use client";

import Link from "next/link";

import type { StoreRibbon } from "@/domain/seasons/store-season";

import { useSeasonPreview } from "./season-preview";

export interface SeasonRibbonProps {
  /** The saved season's ribbon, rendered on the server. */
  live: StoreRibbon | null;
}

/**
 * The season's line in the announcement bar, in place of the store's promises while
 * `data-season-ribbon` is on <html>. Rendered on the server for the saved season, so it is in the
 * page from the first paint; an administrator's preview swaps in its own after hydration. Text and
 * link run inline, so on a phone the link follows the words instead of taking a line of its own.
 */
export function SeasonRibbon({ live }: SeasonRibbonProps) {
  const preview = useSeasonPreview();
  const ribbon = preview ? preview.ribbon : live;
  if (!ribbon) return null;
  return (
    <p className="hidden min-w-0 py-2 type-label text-fg season-ribbon:block">
      <span aria-hidden="true" className="mr-3 mb-px inline-block size-1.5 rotate-45 bg-accent-line align-middle" />
      {ribbon.text}
      {ribbon.link ? (
        <>
          {/* The gap ends the words rather than starting the link: a link that wraps starts flush. */}
          <span className="mr-2" />{" "}
          <Link
            href={ribbon.link.href}
            className="whitespace-nowrap underline decoration-current/35 underline-offset-[0.32em] transition-colors hover:decoration-current"
          >
            {ribbon.link.label}
            <span aria-hidden="true"> →</span>
          </Link>
        </>
      ) : null}
    </p>
  );
}
