import { Fragment, type ReactNode } from "react";

type LineRevealElement = "h1" | "h2" | "h3" | "p" | "div";

/** Milliseconds between one line and the next. */
export const LINE_STAGGER_MS = 90;

export interface LineRevealProps {
  as?: LineRevealElement;
  /** One entry per visual line. Break where a reader would pause, and keep lines short. */
  lines: ReactNode[];
  /** Milliseconds before the first line starts. */
  delay?: number;
  /** Milliseconds between lines. */
  stagger?: number;
  id?: string;
  className?: string;
}

/**
 * Masked line reveal that plays once when the page loads: each line rises out of its own mask.
 *
 * Pure CSS on server-rendered markup, so a hero headline paints without waiting for JavaScript and
 * still reads in full with scripts off. Reduced motion shows the lines in place at once (globals.css).
 * Use it above the fold only; SplitReveal handles headings further down the page.
 */
export function LineReveal({ as: Tag = "h1", lines, delay = 0, stagger = LINE_STAGGER_MS, id, className }: LineRevealProps) {
  return (
    <Tag id={id} className={className}>
      {lines.map((line, index) => (
        <Fragment key={index}>
          {/* A space between lines so screen readers do not run the last and first words together. */}
          {index > 0 ? " " : null}
          {/* The padding gives descenders room inside the mask; the negative margin keeps the leading. */}
          <span className="-mb-[0.12em] block overflow-y-clip pb-[0.12em]">
            <span className="block animate-line-rise" style={{ animationDelay: `${delay + index * stagger}ms` }}>
              {line}
            </span>
          </span>
        </Fragment>
      ))}
    </Tag>
  );
}
