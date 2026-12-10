/**
 * The dashboard's one piece of URL state: how many days its sales figures cover (`?period=7`).
 * Pure, so the page, the period select (a Client Component) and the services read it one way.
 * Like the admin lists, a link leaves out the default, so one period has one URL, and a value that
 * is not on offer falls back to the default instead of failing.
 */
import { z } from "zod";

import { routes } from "@/config/routes";

import type { RawSearchParams } from "../kit/list-query";

/** The periods on offer, in days, in the order the select lists them. */
export const DASHBOARD_PERIODS = [7, 30, 90] as const;

export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

export const DEFAULT_DASHBOARD_PERIOD: DashboardPeriod = 30;

export const DASHBOARD_PERIOD_PARAM = "period";

const periodSchema = z.coerce.number().pipe(z.literal(DASHBOARD_PERIODS)).catch(DEFAULT_DASHBOARD_PERIOD);

/** The period of a dashboard URL. Never throws; a repeated parameter keeps its first value. */
export function parseDashboardPeriod(raw: RawSearchParams): DashboardPeriod {
  const value = raw[DASHBOARD_PERIOD_PARAM];
  return periodSchema.parse(Array.isArray(value) ? value[0] : value);
}

/** "/admin" for the default period, "/admin?period=7" for the others. */
export function dashboardHref(period: DashboardPeriod): string {
  if (period === DEFAULT_DASHBOARD_PERIOD) return routes.admin();
  return `${routes.admin()}?${new URLSearchParams({ [DASHBOARD_PERIOD_PARAM]: String(period) })}`;
}

/** "Last 30 days": the option, and the words the figures are labelled with. */
export function periodLabel(period: DashboardPeriod): string {
  return `Last ${period} days`;
}

/** "vs previous 30 days": what every change on the dashboard is measured against. */
export function comparisonLabel(period: DashboardPeriod): string {
  return `vs previous ${period} days`;
}
