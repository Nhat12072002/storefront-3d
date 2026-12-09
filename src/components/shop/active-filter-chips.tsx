import { X } from "lucide-react";

import { ICON_PROPS } from "@/components/ui/icon";

import type { ActiveFilterChip } from "./active-filters";
import { ListingLink } from "./listing-navigation";

interface ActiveFilterChipsProps {
  chips: readonly ActiveFilterChip[];
  /** The listing without any filter, for "Clear all". */
  clearHref: string;
}

/**
 * The filters in force, one chip each: a chip is a link to the listing without that value, so
 * removing one works before hydration too. "Clear all" closes the row.
 */
export function ActiveFilterChips({ chips, clearHref }: ActiveFilterChipsProps) {
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul className="contents">
        {chips.map((chip) => (
          <li key={chip.key}>
            <ListingLink
              href={chip.href}
              aria-label={`Remove ${chip.group.toLowerCase()} filter: ${chip.label}`}
              className="inline-flex min-h-11 items-center gap-2.5 border border-line-strong pr-3 pl-3.5 type-label transition-colors duration-fast hover:border-fg hover:bg-fg/5"
            >
              {chip.hex ? (
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full border border-line-strong"
                  style={{ backgroundColor: chip.hex }}
                />
              ) : null}
              {chip.label}
              <X {...ICON_PROPS} className="size-3.5" />
            </ListingLink>
          </li>
        ))}
      </ul>
      <ListingLink
        href={clearHref}
        className="inline-flex min-h-11 items-center px-3 type-label text-fg-muted underline decoration-line-strong underline-offset-4 transition-colors duration-fast hover:text-fg"
      >
        Clear all
      </ListingLink>
    </div>
  );
}
