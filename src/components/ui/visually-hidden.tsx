import type { ReactNode } from "react";

/** Text for screen readers only (context for a price, the name of an icon-only link). */
export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
