import { cn } from "@/lib/utils";

export interface SpinnerProps {
  className?: string;
  /** Spoken status ("Adding to cart"). Omit when the surrounding control already says it. */
  label?: string;
}

/**
 * A hairline circle with a turning arc, in the current text colour. It turns six times (under five
 * seconds) and then rests: nothing on the site loops longer without a pause control.
 */
export function Spinner({ className, label }: SpinnerProps) {
  return (
    <span role={label ? "status" : undefined} className={cn("inline-flex size-4 shrink-0", className)}>
      <svg viewBox="0 0 16 16" className="size-full animate-spin" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
        <path d="M8 1.5a6.5 6.5 0 0 1 6.5 6.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
