"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

import { LIST_PARAMS, LIST_SEARCH_MAX_LENGTH } from "./list-query";

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterSelect<TName extends string = string> {
  /** The filter's parameter (a key of the list's `filters`). */
  name: TName;
  /** Visible label: "Status". */
  label: string;
  /** The first option, meaning no filter: "All statuses". */
  allLabel: string;
  options: readonly FilterOption[];
  /**
   * No control in the bar: the filter arrives through a link ("this customer's orders") and only
   * shows as a removable chip. Its options name the value the chip prints.
   */
  isHidden?: boolean;
}

export interface FilterSearch {
  /** Visible label: "Search orders". */
  label: string;
  placeholder?: string;
}

export interface FilterFormProps {
  /** The list page the form submits to. */
  action: string;
  /** Name of the search landmark: "Filter orders". */
  label: string;
  search?: FilterSearch;
  selects: readonly FilterSelect[];
  /** Current value of the search (`q`) and of each select, by parameter name. */
  values: Readonly<Record<string, string>>;
  /** Parameters carried over unchanged: sort, direction, page size, filters without a control. */
  carried: ReadonlyArray<readonly [string, string]>;
}

/** Controls one notch denser than a form page: still 44 px tall. */
const CONTROL_CLASSES = "h-11";

/**
 * The bar's form. Without JavaScript it is a plain GET form to the list (every field, empty ones
 * too, which the list ignores). Once hydrated it drops empty fields, so the URL holds only what
 * narrows the list, and navigates in a transition without scrolling, the Apply button showing
 * the wait. Changing the filters always returns to page 1: the form never carries the page.
 */
export function FilterForm({ action, label, search, selects, values, carried }: FilterFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value.trim() !== "") params.append(name, value.trim());
    }
    const query = params.toString();
    startTransition(() => router.push(query ? `${action}?${query}` : action, { scroll: false }));
  };

  return (
    <form
      method="get"
      action={action}
      role="search"
      aria-label={label}
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-x-3 gap-y-4"
    >
      {carried.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {search ? (
        <Field label={search.label} className="min-w-0 flex-[1_1_16rem]">
          <Input
            type="search"
            name={LIST_PARAMS.q}
            defaultValue={values[LIST_PARAMS.q] ?? ""}
            placeholder={search.placeholder}
            maxLength={LIST_SEARCH_MAX_LENGTH}
            enterKeyHint="search"
            autoComplete="off"
            startIcon={<Search {...ICON_PROPS} className="size-4" />}
            className={CONTROL_CLASSES}
          />
        </Field>
      ) : null}
      {selects.map((select) => (
        <Field key={select.name} label={select.label} className="min-w-0 flex-[1_1_10rem] sm:flex-[0_1_13rem]">
          <Select name={select.name} defaultValue={values[select.name] ?? ""} className={CONTROL_CLASSES}>
            <option value="">{select.allLabel}</option>
            {select.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
      ))}
      <Button type="submit" variant="secondary" size="sm" isLoading={isPending} isMagnetic={false}>
        Apply
      </Button>
    </form>
  );
}
