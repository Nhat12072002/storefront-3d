import { X } from "lucide-react";
import Link from "next/link";

import { formatCount, LIST_PARAMS, type CountNoun, type FilterOption } from "@/components/admin/kit";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { ACCESS_EVENT_OUTCOMES } from "@/domain/access/events";
import {
  AUDIT_DATE_ORDER_MESSAGE,
  AUDIT_LIST,
  AUDIT_TARGETS,
  type AuditListFilters,
  type AuditListQuery,
} from "@/lib/validation/admin/audit";

import {
  AUDIT_ACTION_GROUPS,
  AUDIT_ACTION_LABELS,
  AUDIT_OUTCOME_LABELS,
  AUDIT_TARGET_LABELS,
  formatAuditDay,
} from "./audit-format";
import { AuditFilterForm, type AuditOptionGroup } from "./audit-filter-form";

export const AUDIT_EVENT_NOUN: CountNoun = { one: "event", other: "events" };

const ACTION_GROUPS: readonly AuditOptionGroup[] = AUDIT_ACTION_GROUPS.map((group) => ({
  label: group.label,
  options: group.actions.map((action) => ({ value: action, label: AUDIT_ACTION_LABELS[action] })),
}));
const OUTCOME_OPTIONS: readonly FilterOption[] = ACCESS_EVENT_OUTCOMES.map((outcome) => ({
  value: outcome,
  label: AUDIT_OUTCOME_LABELS[outcome],
}));
const TARGET_OPTIONS: readonly FilterOption[] = AUDIT_TARGETS.map((target) => ({
  value: target,
  label: AUDIT_TARGET_LABELS[target],
}));

type FilterName = keyof AuditListFilters & string;

/** Each filter's chip, "Outcome: Refused", in the order of the form. */
const CHIP_LABELS: Readonly<Record<FilterName, { label: string; value: (value: string) => string }>> = {
  action: { label: "Action", value: (value) => AUDIT_ACTION_LABELS[value as keyof typeof AUDIT_ACTION_LABELS] ?? value },
  outcome: { label: "Outcome", value: (value) => AUDIT_OUTCOME_LABELS[value as keyof typeof AUDIT_OUTCOME_LABELS] ?? value },
  target: { label: "Target", value: (value) => AUDIT_TARGET_LABELS[value as keyof typeof AUDIT_TARGET_LABELS] ?? value },
  from: { label: "From", value: formatAuditDay },
  to: { label: "To", value: formatAuditDay },
};

interface FilterChip {
  key: string;
  label: string;
  href: string;
}

function chipsFor(query: AuditListQuery): FilterChip[] {
  const chips: FilterChip[] = [];
  if (query.q) chips.push({ key: LIST_PARAMS.q, label: `Search: “${query.q}”`, href: AUDIT_LIST.href(query, { q: "" }) });
  for (const name of AUDIT_LIST.filterNames) {
    const value = query.filters[name];
    if (!value) continue;
    const chip = CHIP_LABELS[name];
    const removal: Partial<AuditListFilters> = {};
    removal[name] = undefined;
    chips.push({ key: name, label: `${chip.label}: ${chip.value(value)}`, href: AUDIT_LIST.href(query, { filters: removal }) });
  }
  return chips;
}

/** The URL's parameters the form has no field for (the sort direction), so a search keeps them. */
function carriedParams(query: AuditListQuery): Array<[string, string]> {
  const search = AUDIT_LIST.resetHref(query).split("?")[1] ?? "";
  return Array.from(new URLSearchParams(search));
}

export interface AuditFilterBarProps {
  query: AuditListQuery;
  /** Events matching the search and filters, on every page. */
  total: number;
  /** auditDateRangeError for the query's dates. */
  dateError: string | null;
}

/**
 * The bar above the log, as the kit's FilterBar draws it: the form, the number of events matching,
 * the applied filters as chips that remove themselves, and "Clear all". The kit's bar has no grouped
 * select and no dates, so the log brings its own form (./audit-filter-form.tsx) and lays out the rest
 * the same way. Works without JavaScript.
 */
export function AuditFilterBar({ query, total, dateError }: AuditFilterBarProps) {
  const values: Record<string, string> = { [LIST_PARAMS.q]: query.q };
  for (const name of AUDIT_LIST.filterNames) {
    const value = query.filters[name];
    if (value) values[name] = value;
  }
  const chips = chipsFor(query);
  // A new key whenever the applied values change remounts the form, so its fields show them.
  const formKey = JSON.stringify(values);

  return (
    <div className="mb-6 flex flex-col gap-5">
      <AuditFilterForm
        key={formKey}
        action={AUDIT_LIST.path}
        values={values}
        carried={carriedParams(query)}
        actionGroups={ACTION_GROUPS}
        outcomeOptions={OUTCOME_OPTIONS}
        targetOptions={TARGET_OPTIONS}
        dateError={dateError}
        dateOrderMessage={AUDIT_DATE_ORDER_MESSAGE}
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <p role="status" className="type-label text-fg-muted">
          <span className="type-figure text-fg">{formatCount(total)}</span>{" "}
          {total === 1 ? AUDIT_EVENT_NOUN.one : AUDIT_EVENT_NOUN.other}
        </p>
        {chips.length > 0 ? (
          <ul aria-label="Applied filters" className="flex flex-wrap items-center gap-x-2">
            {chips.map((chip) => (
              <li key={chip.key}>
                <Link
                  href={chip.href}
                  aria-label={`Remove filter ${chip.label}`}
                  className="group/chip inline-flex min-h-11 items-center"
                >
                  <span className="inline-flex h-8 max-w-88 items-center gap-1.5 rounded-xs border border-line-strong pr-1.5 pl-2.5 text-caption text-fg transition-colors duration-base group-hover/chip:border-fg">
                    <span className="truncate">{chip.label}</span>
                    <X {...ICON_PROPS} className="size-3.5 shrink-0 text-fg-muted group-hover/chip:text-fg" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {AUDIT_LIST.isFiltered(query) ? (
          <TextLink href={AUDIT_LIST.resetHref(query)} variant="quiet" className="text-small">
            Clear all
          </TextLink>
        ) : null}
      </div>
    </div>
  );
}
