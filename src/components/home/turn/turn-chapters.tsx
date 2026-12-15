import { cn, padFigure } from "@/lib/utils";

import { STILL } from "./turn-still-classes";
import type { TurnChapter } from "./turn-types";

/** Lines of a chapter enter one after another, 40 ms apart. */
const LINE_STAGGER_MS = 40;
/**
 * Phones and short screens show the headline and this many facts while pinned; the resting list
 * shows them all.
 */
const COMPACT_FACTS = 2;

interface TurnChaptersProps {
  chapters: TurnChapter[];
  /** The chapter of the stop the turn is at or nearest to. */
  active: number;
  /** Chapters the resting layout leaves out (their facts are shown elsewhere). */
  restingHidden?: ReadonlySet<number>;
  className?: string;
}

/** Inline delay of one line of a chapter, so its lines rise in order. */
function lineDelay(line: number, isActive: boolean) {
  return { transitionDelay: isActive ? `${line * LINE_STAGGER_MS}ms` : "0ms" };
}

/**
 * The chapters of the turn as an ordered list in reading order. While the frame is pinned they
 * share one cell: the chapter of the current stop shows, the others are only faded (they stay in
 * the accessibility tree, and the visitor is never interrupted by an announcement while scrolling).
 * A chapter leaves upward and the next rises in from below, line by line. At rest (reduced motion,
 * short screens) the list shows every chapter in turn.
 */
export function TurnChapters({ chapters, active, restingHidden, className }: TurnChaptersProps) {
  return (
    <ol className={cn("grid", STILL.chapters, className)}>
      {chapters.map((chapter, position) => {
        const isActive = position === active;
        const motion = isActive ? "translate-y-0 opacity-100" : position < active ? "-translate-y-3 opacity-0" : "translate-y-3 opacity-0";
        const lineClasses = cn("transition-[opacity,translate] duration-base ease-out", motion, STILL.chapterLine);
        return (
          <li
            key={chapter.key}
            aria-current={isActive ? "step" : undefined}
            className={cn(
              "[grid-area:1/1]",
              !isActive && "pointer-events-none",
              STILL.chapterItem,
              restingHidden?.has(position) && STILL.hidden,
            )}
          >
            <p className={cn("flex items-center gap-3 type-label text-accent", lineClasses)} style={lineDelay(0, isActive)}>
              <span className="type-figure">{padFigure(position + 1)}</span>
              <span aria-hidden="true" className="h-px w-6 bg-current" />
              <span>{chapter.label}</span>
            </p>
            <h3 className={cn("mt-2 max-w-[24ch] text-lead text-fg md:mt-3 lg:mt-4", lineClasses)} style={lineDelay(1, isActive)}>
              {chapter.headline}
            </h3>
            {chapter.facts.length > 0 ? (
              <dl className="mt-2 md:mt-3 lg:mt-5">
                {chapter.facts.map((fact, line) => (
                  <div
                    key={fact.label}
                    className={cn(
                      "flex gap-4 border-t border-line py-1.5 md:py-2 lg:py-2.5",
                      lineClasses,
                      line >= COMPACT_FACTS && cn("max-md:hidden [@media(max-height:45rem)]:hidden", STILL.flex),
                    )}
                    style={lineDelay(line + 2, isActive)}
                  >
                    <dt className="w-[6.5rem] shrink-0 pt-px type-label text-fg-muted md:w-[7.5rem] lg:w-[8.5rem]">{fact.label}</dt>
                    <dd className="min-w-0 text-small text-fg">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
