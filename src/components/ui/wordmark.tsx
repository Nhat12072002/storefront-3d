import { STORE } from "@/config/store";
import { cn, cssVars } from "@/lib/utils";

/**
 * Start offsets of each letter for the assemble animation, in em: alternately from above and below,
 * drawn in toward the centre. Fixed values (not random) so server and client render the same markup.
 */
const LETTER_OFFSETS_Y_EM = [-0.55, 0.62, -0.38, 0.48, -0.66];
const LETTER_PULL_X_EM = 0.22;

export interface WordmarkProps {
  /** Play the letters-assemble intro (once per visit, see intro-script.ts). Off for repeats on a page. */
  isAssembling?: boolean;
  /** Font size and colour come from the caller (`text-title-sm`, `text-display-xl`, `text-accent`). */
  className?: string;
}

/**
 * The SOTTO logotype: Reddit Sans medium capitals on an even, wide spacing. Signature moment
 * "letters-assemble": on the first page of a visit each letter travels onto the baseline while a
 * blueprint rule draws under them and fades. CSS only (globals.css), so it plays before hydration
 * and never under reduced motion.
 */
export function Wordmark({ isAssembling = true, className }: WordmarkProps) {
  const letters = Array.from(STORE.name);
  const centre = (letters.length - 1) / 2;

  return (
    <span
      data-assemble={isAssembling ? "" : undefined}
      className={cn("wordmark relative inline-flex font-sans leading-none font-medium uppercase", className)}
    >
      <span className="sr-only">{STORE.name}</span>
      <span aria-hidden="true" className="inline-flex gap-[0.16em]">
        {letters.map((letter, index) => (
          <span
            key={`${letter}-${index}`}
            className="wordmark-letter inline-block"
            style={cssVars({
              "--i": index,
              "--dx": `${(centre - index) * LETTER_PULL_X_EM}em`,
              "--dy": `${LETTER_OFFSETS_Y_EM[index % LETTER_OFFSETS_Y_EM.length]}em`,
            })}
          >
            {letter}
          </span>
        ))}
      </span>
      <span
        aria-hidden="true"
        className="wordmark-rule absolute inset-x-0 -bottom-[0.14em] h-px origin-left bg-accent-line opacity-0"
      />
    </span>
  );
}
