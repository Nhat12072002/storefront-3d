import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export type TextLinkVariant = "inline" | "standalone" | "quiet";

export interface TextLinkProps extends Omit<ComponentProps<typeof Link>, "children"> {
  variant?: TextLinkVariant;
  /** Opens in a new tab with rel="noreferrer" and says so to screen readers. Use for other sites only. */
  isExternal?: boolean;
  children: ReactNode;
}

/**
 * inline: underlined accent link inside running text.
 * standalone: "View all headphones" under a section; a hairline draws in on hover, the arrow nudges.
 * quiet: navigation lists (footer, filters); muted until hovered.
 */
const VARIANTS: Record<TextLinkVariant, string> = {
  inline:
    "text-accent underline decoration-current/35 decoration-1 underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current",
  standalone:
    "group/link relative inline-flex min-h-11 items-center gap-2 font-medium text-fg after:absolute after:inset-x-0 after:bottom-2 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-slow after:ease-out hover:after:scale-x-100",
  quiet: "inline-flex min-h-11 items-center text-fg-muted transition-colors duration-base hover:text-fg",
};

/** Text links built on next/link. Internal `href` values come from routes.*. */
export function TextLink({ variant = "inline", isExternal = false, className, children, ...props }: TextLinkProps) {
  const externalProps = isExternal ? { target: "_blank", rel: "noreferrer" } : {};
  const Arrow = isExternal ? ArrowUpRight : ArrowRight;

  return (
    <Link className={cn(VARIANTS[variant], className)} {...externalProps} {...props}>
      {children}
      {variant === "standalone" ? (
        <Arrow
          {...ICON_PROPS}
          className="size-4 shrink-0 transition-transform duration-base ease-out group-hover/link:translate-x-0.5"
        />
      ) : null}
      {isExternal ? <span className="sr-only"> (opens in a new tab)</span> : null}
    </Link>
  );
}
