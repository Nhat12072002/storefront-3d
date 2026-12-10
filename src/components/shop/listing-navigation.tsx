"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useTransition,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

interface ListingNavigationValue {
  /** Moves the listing to a new URL state without scrolling, inside a transition. */
  navigate: (href: string) => void;
  /** True while the next listing state is loading. */
  isPending: boolean;
}

const ListingNavigationContext = createContext<ListingNavigationValue | null>(null);

/**
 * Shared by the filters, the chips and the results of one listing. Filter changes are navigations
 * (the URL is the state); running them in a transition keeps the current products on screen, dimmed,
 * until the new ones arrive, instead of flashing the skeleton on every click.
 */
export function ListingNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const navigate = useCallback(
    (href: string) => startTransition(() => router.push(href, { scroll: false })),
    [router],
  );
  const value = useMemo(() => ({ navigate, isPending }), [navigate, isPending]);

  return <ListingNavigationContext value={value}>{children}</ListingNavigationContext>;
}

export function useListingNavigation(): ListingNavigationValue {
  const value = useContext(ListingNavigationContext);
  if (!value) throw new Error("useListingNavigation must be used inside <ListingNavigation>.");
  return value;
}

function isModifiedClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

/**
 * A link to another state of the same listing (a chip, "Clear all"). It is a real link, so it works
 * before hydration and opens in a new tab; a plain click goes through the listing transition.
 */
export function ListingLink({ href, onClick, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const { navigate } = useListingNavigation();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || isModifiedClick(event)) return;
    event.preventDefault();
    navigate(href);
  };
  return <Link href={href} scroll={false} onClick={handleClick} {...props} />;
}

/**
 * The results region. While a new state loads it dims and a blueprint hairline runs along its top
 * edge; `aria-busy` tells assistive technology the list is being replaced.
 */
export function ListingResults({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  const { isPending } = useListingNavigation();
  return (
    <div id={id} aria-busy={isPending || undefined} className={cn("relative scroll-mt-[calc(var(--spacing-header)+1rem)]", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 -top-px h-px origin-left bg-accent-line transition-[scale,opacity] ease-out",
          isPending ? "scale-x-100 opacity-100 duration-draw" : "scale-x-0 opacity-0 duration-fast",
        )}
      />
      <div className={cn("transition-opacity duration-base ease-standard", isPending && "opacity-45")}>{children}</div>
    </div>
  );
}
