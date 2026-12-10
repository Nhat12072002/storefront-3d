"use client";

import Link from "next/link";

import { routes } from "@/config/routes";
import type { StoreSeason } from "@/domain/seasons/store-season";

import { endSeasonPreview } from "./season-preview";

export interface SeasonPreviewBarProps {
  season: StoreSeason;
  /** False on a page the season leaves out. */
  showsHere: boolean;
}

/**
 * The strip along the foot of the store while an administrator previews a season in this tab:
 * what it is, the way back to the editor and the way out. Nothing was saved, so nobody else sees it.
 */
export function SeasonPreviewBar({ season, showsHere }: SeasonPreviewBarProps) {
  return (
    <aside
      aria-label="Season preview"
      className="fixed inset-x-3 bottom-3 z-toast flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xs border border-line-strong ground-ink px-4 py-2.5 shadow-[0_8px_32px_rgb(0_0_0/0.25)] sm:right-auto sm:left-1/2 sm:-translate-x-1/2"
    >
      <p className="flex flex-wrap items-center gap-x-2 type-label">
        <span aria-hidden="true" className="size-1.5 rotate-45 bg-accent-line" />
        Previewing {season.name}, only you see it
        {showsHere ? null : <span className="text-fg-muted">· not shown on this page</span>}
      </p>
      <span className="flex items-center gap-4 text-small">
        <Link
          href={routes.adminSeasons()}
          className="min-h-11 content-center underline decoration-current/35 underline-offset-[0.32em] hover:decoration-current"
        >
          Back to the editor
        </Link>
        <button
          type="button"
          onClick={endSeasonPreview}
          className="min-h-11 underline decoration-current/35 underline-offset-[0.32em] hover:decoration-current"
        >
          End preview
        </button>
      </span>
    </aside>
  );
}
