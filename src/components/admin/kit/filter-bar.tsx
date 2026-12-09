import { X } from "lucide-react";
import Link from "next/link";

import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { cn } from "@/lib/utils";

import { FilterForm, type FilterSearch, type FilterSelect } from "./filter-form";
import { formatCount, type CountNoun } from "./format";
import { LIST_PARAMS, type AdminList, type AdminListQuery, type FilterSchemas, type FilterValues } from "./list-query";

export type { FilterOption, FilterSearch, FilterSelect } from "./filter-form";

interface FilterChip {
  key: string;
  label: string;
  href: string;
}

export interface FilterBarProps<TSort extends string, TFilters extends FilterSchemas> {
  list: AdminList<TSort, TFilters>;
  query: AdminListQuery<TSort, TFilters>;
  /** Name of the search landmark: "Filter orders". */
  label: string;
  /** The search box; omit when the list has no search. */
  search?: FilterSearch;
  /** One select per filter, in the order they show. */
  selects?: readonly FilterSelect<keyof TFilters & string>[];
  /** Rows matching the current search and filters (all pages). */
  total: number;
  /** What the rows are: { one: "order", other: "orders" }. */
  noun: CountNoun;
  className?: string;
}

function chipsFor<TSort extends string, TFilters extends FilterSchemas>(
  { list, query, selects = [] }: Pick<FilterBarProps<TSort, TFilters>, "list" | "query" | "selects">,
): FilterChip[] {
  const chips: FilterChip[] = [];
  if (query.q) chips.push({ key: LIST_PARAMS.q, label: `Search: “${query.q}”`, href: list.href(query, { q: "" }) });
  for (const name of list.filterNames) {
    const value = query.filters[name];
    if (value === undefined || value === null || value === "") continue;
    const select = selects.find((candidate) => candidate.name === name);
    const text = String(value);
    const valueLabel = select?.options.find((option) => option.value === text)?.label ?? text;
    const removal: Partial<FilterValues<TFilters>> = {};
    removal[name] = undefined;
    chips.push({
      key: name,
      label: `${select?.label ?? name}: ${valueLabel}`,
      href: list.href(query, { filters: removal }),
    });
  }
  return chips;
}

/** The parameters the form must keep: everything in the list's URL except the search, the page and its own selects. */
function carriedParams<TSort extends string, TFilters extends FilterSchemas>(
  list: AdminList<TSort, TFilters>,
  query: AdminListQuery<TSort, TFilters>,
  visibleSelects: ReadonlySet<string>,
): Array<[string, string]> {
  const search = list.href(query, { q: "" }).split("?")[1] ?? "";
  return Array.from(new URLSearchParams(search)).filter(([name]) => !visibleSelects.has(name));
}

/**
 * The bar above an admin list: a GET form (search box, a select per filter, Apply) bound to the
 * URL, the applied filters as chips that remove themselves, "Clear all", and the number of rows
 * matching. It works without JavaScript. Render it in the list page's data component, after
 * parsing the query with the list's `parse`.
 */
export function FilterBar<TSort extends string, TFilters extends FilterSchemas>({
  list,
  query,
  label,
  search,
  selects = [],
  total,
  noun,
  className,
}: FilterBarProps<TSort, TFilters>) {
  const shownSelects = selects.filter((select) => !select.isHidden);
  const visibleNames = new Set<string>(shownSelects.map((select) => select.name));
  const values: Record<string, string> = { [LIST_PARAMS.q]: query.q };
  for (const select of shownSelects) {
    const value = query.filters[select.name];
    if (value !== undefined && value !== null) values[select.name] = String(value);
  }
  const chips = chipsFor({ list, query, selects });
  // A new key whenever the applied values change remounts the form, so its fields show them.
  const formKey = JSON.stringify(values);

  return (
    <div className={cn("mb-6 flex flex-col gap-5", className)}>
      <FilterForm
        key={formKey}
        action={list.path}
        label={label}
        search={search}
        selects={shownSelects}
        values={values}
        carried={carriedParams(list, query, visibleNames)}
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <p role="status" className="type-label text-fg-muted">
          <span className="type-figure text-fg">{formatCount(total)}</span> {total === 1 ? noun.one : noun.other}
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
        {list.isFiltered(query) ? (
          <TextLink href={list.resetHref(query)} variant="quiet" className="text-small">
            Clear all
          </TextLink>
        ) : null}
      </div>
    </div>
  );
}
