import { POLICIES } from "@/config/store";
import { formatMoney, type Money } from "@/lib/money";
import { clamp, cssVars } from "@/lib/utils";

interface FreeShippingMeterProps {
  /** Remaining spend to unlock free standard shipping; 0 when unlocked; null when no rule applies. */
  remaining: Money | null;
}

/**
 * A blueprint hairline that fills toward free standard shipping, with the remaining amount in plain
 * words. Renders nothing when the store has no free-shipping rule.
 */
export function FreeShippingMeter({ remaining }: FreeShippingMeterProps) {
  if (remaining === null) return null;
  const threshold = POLICIES.freeShippingThresholdCents;
  const progress = clamp((threshold - remaining) / threshold, 0, 1);
  const isUnlocked = remaining === 0;

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-caption">
        {isUnlocked ? (
          <span className="text-success">Free standard shipping unlocked.</span>
        ) : (
          <>
            Add <span className="type-figure font-medium">{formatMoney(remaining)}</span> for free standard shipping.
          </>
        )}
      </p>
      <div
        role="meter"
        aria-label="Progress toward free standard shipping"
        aria-valuemin={0}
        aria-valuemax={threshold / 100}
        aria-valuenow={Math.round((threshold - remaining) / 100)}
        className="relative h-px w-full bg-line"
      >
        <span
          className="absolute inset-y-0 left-0 w-full origin-left scale-x-(--progress) bg-accent-line transition-transform duration-slow ease-out"
          style={cssVars({ "--progress": progress })}
        />
        <span
          aria-hidden="true"
          className="absolute top-1/2 size-1.5 -translate-1/2 rounded-full bg-accent-line transition-[left] duration-slow ease-out"
          style={{ left: `${progress * 100}%` }}
        />
      </div>
    </div>
  );
}
