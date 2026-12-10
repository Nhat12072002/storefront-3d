"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition, type ChangeEvent } from "react";

import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

import {
  DASHBOARD_PERIOD_PARAM,
  DASHBOARD_PERIODS,
  dashboardHref,
  periodLabel,
  type DashboardPeriod,
} from "./period";

const FIELD_CLASSES = "w-full sm:w-52";

/** Controls one notch denser than a form page, like the list filters: still 44 px tall. */
const CONTROL_CLASSES = "h-11";

export interface PeriodSelectProps {
  period: DashboardPeriod;
}

/**
 * The period the dashboard's sales figures cover. Without JavaScript it is a GET form with a
 * button; once hydrated, choosing a period navigates at once in a transition, without scrolling,
 * and the select keeps showing the choice (and a spinner) until the new figures arrive. The page
 * re-renders in place, so focus stays on the select.
 */
export function PeriodSelect({ period }: PeriodSelectProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [shownPeriod, showPeriod] = useOptimistic(period);

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = DASHBOARD_PERIODS.find((days) => String(days) === event.currentTarget.value);
    if (next === undefined) return;
    startTransition(() => {
      showPeriod(next);
      router.push(dashboardHref(next), { scroll: false });
    });
  };

  return (
    <form method="get" action={routes.admin()} className="flex w-full items-end gap-3 sm:w-auto">
      <Field label="Period" className={FIELD_CLASSES}>
        <Select
          name={DASHBOARD_PERIOD_PARAM}
          value={String(shownPeriod)}
          onChange={handleChange}
          aria-busy={isPending || undefined}
          className={CONTROL_CLASSES}
        >
          {DASHBOARD_PERIODS.map((days) => (
            <option key={days} value={days}>
              {periodLabel(days)}
            </option>
          ))}
        </Select>
      </Field>
      <span aria-hidden="true" className={cn("mb-3.5 text-fg-muted transition-opacity duration-base", !isPending && "opacity-0")}>
        <Spinner />
      </span>
      <noscript>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-xs border border-fg px-4 text-small font-medium text-fg"
        >
          Show
        </button>
      </noscript>
    </form>
  );
}

/** The select's place while the page reads its URL: the label and an empty control, the same size. */
export function PeriodSelectFallback() {
  return (
    <div aria-hidden="true" className="flex w-full items-end gap-3 sm:w-auto">
      <div className={cn("flex flex-col gap-2", FIELD_CLASSES)}>
        <span className="text-small font-medium text-fg">Period</span>
        <span className={cn("block rounded-xs border-b border-b-control bg-field", CONTROL_CLASSES)} />
      </div>
      <span className="size-4" />
    </div>
  );
}
