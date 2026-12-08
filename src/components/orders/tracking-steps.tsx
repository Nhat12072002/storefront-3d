import { cn } from "@/lib/utils";
import type { TrackingStepDTO } from "@/types/order";

const STEP_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const DOT_CLASSES: Record<TrackingStepDTO["state"], string> = {
  done: "border-accent-line bg-accent-line",
  current: "border-accent-line bg-ground ring-4 ring-accent-line/20",
  upcoming: "border-line-strong bg-ground",
};

/**
 * The way of an order as a measured line: one dot per step, filled in blueprint as it is done.
 * Across on wide screens, down the left edge on phones.
 */
export function TrackingSteps({ steps, className }: { steps: readonly TrackingStepDTO[]; className?: string }) {
  return (
    <ol className={cn("grid grid-cols-1 md:grid-cols-6", className)}>
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        const isLineDone = step.state === "done" && steps[index + 1]?.state !== "upcoming";
        return (
          <li key={step.key} className="relative flex gap-4 pb-7 md:flex-col md:gap-5 md:pb-0">
            {!isLast ? (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-4 bottom-0 left-[5px] w-px md:top-[5px] md:right-0 md:bottom-auto md:left-5 md:h-px md:w-auto",
                  isLineDone ? "bg-accent-line" : "bg-line-strong",
                )}
              />
            ) : null}
            <span aria-hidden="true" className={cn("relative mt-1 size-3 shrink-0 rounded-full border md:mt-0", DOT_CLASSES[step.state])} />
            <div className="flex flex-col gap-1 md:pr-4">
              <p className={cn("type-label", step.state === "upcoming" ? "text-fg-muted" : "text-fg")}>
                {step.label}
                {step.state === "current" ? <span className="sr-only"> (current step)</span> : null}
              </p>
              <p className="type-label text-fg-muted">
                {step.at ? <time dateTime={step.at}>{STEP_DATE.format(new Date(step.at))}</time> : "—"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
