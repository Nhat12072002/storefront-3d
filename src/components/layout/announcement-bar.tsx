import { POLICIES } from "@/config/store";
import { formatMoney } from "@/lib/money";

const MESSAGES = [
  `Free standard shipping over ${formatMoney(POLICIES.freeShippingThresholdCents)}`,
  `${POLICIES.returnWindowDays}-day returns`,
  `${POLICIES.warrantyYears}-year warranty`,
] as const;

/**
 * The thin ink band above the header: the three promises of the store, in mono. Static (no marquee),
 * so it never moves under the reader; phones show the first promise only.
 */
export function AnnouncementBar() {
  return (
    <div className="ground-ink">
      <div className="mx-auto flex min-h-9 w-full max-w-page items-center justify-between gap-6 px-margin">
        <ul className="flex items-center gap-8 type-label text-fg-muted">
          {MESSAGES.map((message, index) => (
            <li key={message} className={index === 0 ? "flex items-center gap-8" : "hidden items-center gap-8 md:flex"}>
              {index > 0 ? <span aria-hidden="true" className="h-px w-6 bg-line-strong" /> : null}
              <span className={index === 0 ? "text-fg" : undefined}>{message}</span>
            </li>
          ))}
        </ul>
        <p className="hidden type-label text-fg-muted lg:block">Demo store, no orders are fulfilled</p>
      </div>
    </div>
  );
}
