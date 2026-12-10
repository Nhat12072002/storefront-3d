import { EffectsSwitch } from "@/components/seasons/effects-switch";
import { SeasonRibbon } from "@/components/seasons/season-ribbon";
import { POLICIES } from "@/config/store";
import type { StoreSeason } from "@/domain/seasons/store-season";
import { formatMoney } from "@/lib/money";

const MESSAGES = [
  `Free standard shipping over ${formatMoney(POLICIES.freeShippingThresholdCents)}`,
  `${POLICIES.returnWindowDays}-day returns`,
  `${POLICIES.warrantyYears}-year warranty`,
] as const;

/**
 * The thin ink band above the header: the three promises of the store, in mono. Static (no marquee),
 * so it never moves under the reader; phones show the first promise only.
 *
 * While a season with a ribbon shows, its line takes the promises' place, and while its effect
 * draws, the visitor's switch for it sits at the end. Both follow marks the store's inline script
 * puts on <html> before this band is parsed, so the band is drawn once, in its final state.
 */
export function AnnouncementBar({ season }: { season: StoreSeason | null }) {
  return (
    <div className="ground-ink">
      <div className="mx-auto flex min-h-9 w-full max-w-page items-center justify-between gap-x-4 px-margin sm:gap-x-6">
        <ul className="flex items-center gap-8 type-label text-fg-muted season-ribbon:hidden">
          {MESSAGES.map((message, index) => (
            <li key={message} className={index === 0 ? "flex items-center gap-8" : "hidden items-center gap-8 md:flex"}>
              {index > 0 ? <span aria-hidden="true" className="h-px w-6 bg-line-strong" /> : null}
              <span className={index === 0 ? "text-fg" : undefined}>{message}</span>
            </li>
          ))}
        </ul>
        <SeasonRibbon live={season?.ribbon ?? null} />
        <div className="flex shrink-0 items-center gap-6">
          <p className="hidden type-label text-fg-muted lg:block">Demo store, no orders are fulfilled</p>
          <EffectsSwitch />
        </div>
      </div>
    </div>
  );
}
