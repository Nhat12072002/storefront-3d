"use client";

import { useEffect, useState } from "react";

import { cn, padFigure } from "@/lib/utils";

export interface SectionIndexItem {
  /** Id of the section the entry jumps to. */
  id: string;
  label: string;
  /** Short mono note after the label, such as a count. */
  note?: string;
}

export interface SectionIndexProps {
  /** Names the navigation landmark and heads the list ("On this sheet"). */
  title: string;
  items: readonly SectionIndexItem[];
  className?: string;
  /** Layout of the list itself (columns on wider phones, for example). */
  listClassName?: string;
}

/** A section is the one being read once its top passes this share of the viewport height. */
const READING_LINE = 0.3;
/** Pixels of slack when testing whether the page is scrolled to its end. */
const END_OF_PAGE_SLACK_PX = 2;

function findActiveId(ids: readonly string[]): string | null {
  const isAtEnd =
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - END_OF_PAGE_SLACK_PX;
  // The last sections may be too short to reach the reading line: at the end, the last one is read.
  if (isAtEnd) return ids[ids.length - 1] ?? null;
  const line = window.innerHeight * READING_LINE;
  let activeId: string | null = null;
  for (const id of ids) {
    const top = document.getElementById(id)?.getBoundingClientRect().top;
    if (top !== undefined && top <= line) activeId = id;
  }
  return activeId ?? ids[0] ?? null;
}

/** Id of the section being read, followed on scroll (one measurement per frame). Null on the server. */
function useActiveSection(ids: readonly string[]): string | null {
  const [activeId, setActiveId] = useState<string | null>(null);
  const idList = ids.join(" ");

  useEffect(() => {
    const watched = idList.split(" ");
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setActiveId(findActiveId(watched)));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [idList]);

  return activeId;
}

/**
 * The contents of a long sheet: numbered links to its sections. The section being read takes the
 * blueprint, its tick lengthens, and assistive technology hears it as the current location. The
 * links are plain anchors, so they work before hydration; the smooth scroll picks them up after.
 */
export function SectionIndex({ title, items, className, listClassName }: SectionIndexProps) {
  const activeId = useActiveSection(items.map((item) => item.id));

  return (
    <nav aria-label={title} className={className}>
      <p className="type-label text-fg-muted">{title}</p>
      <ol className={cn("mt-3 flex flex-col", listClassName)}>
        {items.map((item, index) => {
          const isActive = item.id === activeId;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "group/entry flex min-h-11 items-center gap-3 py-1.5 text-small transition-colors duration-base hover:text-fg",
                  isActive ? "text-fg" : "text-fg-muted",
                )}
              >
                <span
                  className={cn(
                    "type-figure text-caption transition-colors duration-slow",
                    isActive ? "text-accent" : "text-fg-muted",
                  )}
                >
                  {padFigure(index + 1)}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-px shrink-0 transition-[width,background-color] duration-slow ease-out",
                    isActive ? "w-6 bg-accent-line" : "w-3 bg-line-strong group-hover/entry:w-5",
                  )}
                />
                <span className="min-w-0 flex-1">{item.label}</span>
                {item.note ? <span className="type-label type-figure text-fg-muted">{item.note}</span> : null}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
