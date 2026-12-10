"use client";

import { AlertCircle, Check } from "lucide-react";
import type { Ref } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { formatRatio, GROUND_LABELS, type ContrastCheck } from "@/domain/appearance";
import { cn } from "@/lib/utils";

function PairRow({ check }: { check: ContrastCheck }) {
  return (
    <li className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 border-t border-line py-2.5 first:border-t-0">
      <span
        aria-hidden="true"
        className="flex h-8 items-center justify-center rounded-xs border border-line text-small font-medium"
        style={{ backgroundColor: check.background, color: check.foreground }}
      >
        Aa
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-small text-fg">{check.label}</span>
        <span className="type-label text-fg-muted normal-case">
          on the {GROUND_LABELS[check.ground].toLowerCase()} · needs {check.target}:1
        </span>
      </span>
      <span className={cn("type-figure inline-flex items-center gap-1.5 text-small", check.passes ? "text-fg" : "text-error")}>
        {check.passes ? (
          <Check {...ICON_PROPS} className="size-4 text-success" />
        ) : (
          <AlertCircle {...ICON_PROPS} className="size-4" />
        )}
        {formatRatio(check.ratio)}:1
        <span className="sr-only">{check.passes ? ", passes" : ", below AA"}</span>
      </span>
    </li>
  );
}

export interface ContrastReportProps {
  checks: readonly ContrastCheck[];
  /** Focused after a refused save, so the failing pairs are read next. */
  ref?: Ref<HTMLElement>;
  className?: string;
}

/**
 * Every colour pair a visitor reads, on every ground, against WCAG 2.2 AA: 4.5:1 for text, 3:1 for
 * rules, rings and controls. Failing pairs are listed open; the passing ones fold away. A failing
 * pair blocks the save, here and on the server.
 */
export function ContrastReport({ checks, ref, className }: ContrastReportProps) {
  const failing = checks.filter((check) => !check.passes);
  const passing = checks.filter((check) => check.passes);
  const isClean = failing.length === 0;
  return (
    <section ref={ref} tabIndex={-1} aria-labelledby="appearance-contrast-title" className={cn("flex flex-col gap-3 focus-visible:outline-offset-4", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="appearance-contrast-title" className="type-label text-fg-muted">
          Contrast, WCAG 2.2 AA
        </h2>
        <span className="type-label type-figure text-fg-muted">{checks.length} pairs</span>
      </div>
      <p
        role="status"
        className={cn(
          "flex items-start gap-2 border-l-2 py-1 pl-3 text-small",
          isClean ? "border-accent-line text-fg" : "border-error text-fg",
        )}
      >
        {isClean ? (
          <>
            <Check {...ICON_PROPS} className="mt-0.5 size-4 shrink-0 text-success" />
            Every pair passes. This appearance can be saved.
          </>
        ) : (
          <>
            <AlertCircle {...ICON_PROPS} className="mt-0.5 size-4 shrink-0 text-error" />
            {failing.length === 1 ? "One pair is" : `${failing.length} pairs are`} below AA. Saving waits until{" "}
            {failing.length === 1 ? "it passes" : "they pass"}.
          </>
        )}
      </p>
      {isClean ? null : <ul aria-label="Pairs below AA">{failing.map((check) => <PairRow key={check.id} check={check} />)}</ul>}
      <details className="group/pairs">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-small text-accent underline decoration-current/35 underline-offset-[0.32em] hover:decoration-current [&::-webkit-details-marker]:hidden">
          <span className="group-open/pairs:hidden">Show the {passing.length} passing pairs</span>
          <span className="hidden group-open/pairs:inline">Hide the passing pairs</span>
        </summary>
        <ul aria-label="Pairs that pass" className="pt-1">
          {passing.map((check) => (
            <PairRow key={check.id} check={check} />
          ))}
        </ul>
      </details>
    </section>
  );
}
