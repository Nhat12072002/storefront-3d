"use client";

import Link from "next/link";
import { useLayoutEffect, useTransition } from "react";

import { endAppearancePreviewAction } from "@/actions/admin/appearance";
import { routes } from "@/config/routes";

export interface PreviewRibbonProps {
  /** The draft's attributes for <html>; null removes one. */
  attributes: Readonly<Record<string, string | null>>;
  /** Pairs below AA in the draft: said on the ribbon, since the draft cannot be saved like this. */
  failingPairs: number;
}

/**
 * The strip along the foot of the store while an administrator previews a draft: what this is, the
 * way back to the editor and the way out. It also puts the draft's mode and motion switch on
 * <html> while it is shown, and puts the saved ones back when the preview ends.
 */
export function PreviewRibbon({ attributes, failingPairs }: PreviewRibbonProps) {
  const [isEnding, startEnding] = useTransition();

  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = Object.fromEntries(Object.keys(attributes).map((name) => [name, root.getAttribute(name)]));
    for (const [name, value] of Object.entries(attributes)) {
      if (value === null) root.removeAttribute(name);
      else root.setAttribute(name, value);
    }
    return () => {
      for (const [name, value] of Object.entries(previous)) {
        if (value === null) root.removeAttribute(name);
        else root.setAttribute(name, value);
      }
    };
  }, [attributes]);

  return (
    <aside
      aria-label="Draft preview"
      className="fixed inset-x-3 bottom-3 z-toast flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xs border border-line-strong ground-ink px-4 py-2.5 shadow-[0_8px_32px_rgb(0_0_0/0.25)] sm:right-auto sm:left-1/2 sm:-translate-x-1/2"
    >
      <p className="flex items-center gap-2 type-label">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-line" />
        Draft preview, only you see it
        {failingPairs > 0 ? <span className="text-error">· {failingPairs} below AA</span> : null}
      </p>
      <span className="flex items-center gap-4 text-small">
        <Link href={routes.adminAppearance()} className="min-h-11 content-center underline decoration-current/35 underline-offset-[0.32em] hover:decoration-current">
          Back to the editor
        </Link>
        <button
          type="button"
          disabled={isEnding}
          onClick={() => startEnding(async () => void (await endAppearancePreviewAction()))}
          className="min-h-11 underline decoration-current/35 underline-offset-[0.32em] hover:decoration-current disabled:opacity-60"
        >
          {isEnding ? "Ending" : "End preview"}
        </button>
      </span>
    </aside>
  );
}
