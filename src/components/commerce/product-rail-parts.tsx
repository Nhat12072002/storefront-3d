"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import type { RefObject } from "react";

import { SplitReveal } from "@/components/motion/split-reveal";
import { IconButton } from "@/components/ui/icon-button";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { cn } from "@/lib/utils";

import { scrollRailTo, type RailState } from "./use-rail";

const COUNTER_DIGITS = 2;

function pad(value: number): string {
  return String(value).padStart(COUNTER_DIGITS, "0");
}

export function RailHeading({ id, title, label }: { id: string; title: string; label?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 md:gap-5">
      {label ? (
        <p className="type-label flex items-center gap-3 text-fg-muted">
          <span aria-hidden="true" className="h-px w-6 bg-current" />
          <span>{label}</span>
        </p>
      ) : null}
      <SplitReveal as="h2" id={id} className="max-w-[18ch] text-headline">
        {title}
      </SplitReveal>
    </div>
  );
}

interface RailControlsProps {
  state: RailState;
  total: number;
  trackRef: RefObject<HTMLElement | null>;
  href?: string;
  hrefLabel: string;
}

/** Counter, back and forward arrows (stopped at the ends) and the "View all" link. */
export function RailControls({ state, total, trackRef, href, hrefLabel }: RailControlsProps) {
  const step = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    scrollRailTo(track, state.firstVisible + direction * state.perView);
  };

  return (
    <div className="flex shrink-0 items-center justify-between gap-6 md:justify-end">
      {state.isScrollable ? (
        <div className="flex items-center gap-4">
          <p aria-hidden="true" className={cn("type-label type-figure text-fg-muted", state.lastVisible === 0 && "invisible")}>
            <span className="text-fg">{pad(state.lastVisible)}</span> / {pad(total)}
          </p>
          <div className="flex items-center gap-1">
            <IconButton
              label="Show previous products"
              icon={<ArrowLeft {...ICON_PROPS} className="size-5" />}
              variant="outline"
              shape="circle"
              disabled={!state.canGoBack}
              onClick={() => step(-1)}
            />
            <IconButton
              label="Show next products"
              icon={<ArrowRight {...ICON_PROPS} className="size-5" />}
              variant="outline"
              shape="circle"
              disabled={!state.canGoForward}
              onClick={() => step(1)}
            />
          </div>
        </div>
      ) : null}
      {href ? (
        <TextLink href={href} variant="standalone" className="order-first md:order-last">
          {hrefLabel}
        </TextLink>
      ) : null}
    </div>
  );
}

/**
 * The rail's scroll position as a blueprint segment on a hairline (custom properties from
 * useRailState; the segment has no width until the rail is first measured).
 */
export function RailProgress() {
  return (
    <div aria-hidden="true" className="relative h-px w-full bg-line">
      <span className="absolute inset-y-0 left-[calc(var(--rail-progress)*(100%_-_var(--rail-thumb)*100%))] w-[calc(var(--rail-thumb)*100%)] bg-accent-line transition-[left] duration-fast ease-out" />
    </div>
  );
}
