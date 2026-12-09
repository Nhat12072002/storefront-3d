import type { ReactNode } from "react";

import { DrawLine } from "@/components/motion/draw-line";
import { cn } from "@/lib/utils";

import { CHECKOUT_STEPS, nextStep, stepIndex, stepNumberId, type CheckoutStepKey } from "./checkout-steps";

const INDEX_DIGITS = 2;

export interface CheckoutStepProps {
  step: CheckoutStepKey;
  /** Right end of the heading row: a sign-in link, a status. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * One numbered section of the checkout form. The numbers sit in a gutter like the notes on a
 * technical drawing, and a hairline runs down from each number to the next: it draws in blueprint as
 * the shopper scrolls and inks the next number when it arrives (DrawLine, "the line carries the
 * colour"), so the gutter reads as progress through the order. The first number starts inked.
 */
export function CheckoutStep({ step, aside, className, children }: CheckoutStepProps) {
  const { id, title } = CHECKOUT_STEPS[step];
  const headingId = `${id}-title`;
  const following = nextStep(step);
  const isFirst = stepIndex(step) === 1;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        "grid scroll-mt-8 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[3rem_minmax(0,1fr)] sm:gap-x-5",
        className,
      )}
    >
      <div className="flex flex-col items-start pt-[0.3em]">
        <span
          id={stepNumberId(step)}
          data-line-receiver=""
          data-inked={isFirst ? "" : undefined}
          className="type-figure text-small text-fg-muted transition-colors duration-slow ease-out data-inked:text-accent"
        >
          {String(stepIndex(step)).padStart(INDEX_DIGITS, "0")}
        </span>
        {following ? (
          <DrawLine receiverId={stepNumberId(following)} className="mt-3 ml-[0.55em] min-h-16 flex-1" />
        ) : null}
      </div>
      <div className={cn("min-w-0", following ? "pb-14 md:pb-20" : null)}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id={headingId} className="text-title-sm">
            {title}
          </h2>
          {aside}
        </div>
        <div className="mt-6 md:mt-8">{children}</div>
      </div>
    </section>
  );
}
