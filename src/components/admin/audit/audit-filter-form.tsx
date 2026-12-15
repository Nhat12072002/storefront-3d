"use client";

import { AlertCircle, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";

import type { FilterOption } from "@/components/admin/kit/filter-form";
import { LIST_PARAMS, LIST_SEARCH_MAX_LENGTH } from "@/components/admin/kit/list-query";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

/** One <optgroup> of the action select. */
export interface AuditOptionGroup {
  label: string;
  options: readonly FilterOption[];
}

export interface AuditFilterFormProps {
  /** The log's page, which the form submits to. */
  action: string;
  /** Current value of each field, by parameter name (q, action, outcome, target, from, to). */
  values: Readonly<Record<string, string>>;
  /** Parameters carried over unchanged: the sort direction. */
  carried: ReadonlyArray<readonly [string, string]>;
  actionGroups: readonly AuditOptionGroup[];
  outcomeOptions: readonly FilterOption[];
  targetOptions: readonly FilterOption[];
  /** The URL's dates are the wrong way round: shown under the fields, with "To" marked invalid. */
  dateError: string | null;
  /** The same words, for the check made here before the form leaves. */
  dateOrderMessage: string;
}

/** The kit's filter controls: one notch denser than a form page, still 44 px tall. */
const CONTROL_CLASSES = "h-11";
const SELECT_FIELD_CLASSES = "min-w-0 flex-[1_1_10rem] sm:flex-[0_1_13rem]";
const DATE_FIELD_CLASSES = "min-w-0 flex-[1_1_9rem] sm:flex-[0_1_11rem]";

/**
 * The audit log's filter form: the kit's FilterForm (search box, selects, Apply, the same GET form
 * without JavaScript) with what the log needs beyond it, an action select grouped by area and a
 * range of days. Once hydrated it drops empty fields, navigates in a transition without scrolling,
 * and refuses a reversed range here, with the same words the page shows for one typed into the URL.
 */
export function AuditFilterForm({
  action,
  values,
  carried,
  actionGroups,
  outcomeOptions,
  targetOptions,
  dateError,
  dateOrderMessage,
}: AuditFilterFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rangeError, setRangeError] = useState(dateError);
  const toRef = useRef<HTMLInputElement>(null);
  const rangeErrorId = useId();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const data = new FormData(event.currentTarget);
    const from = String(data.get("from") ?? "");
    const to = String(data.get("to") ?? "");
    // ISO days compare as text.
    if (from && to && from > to) {
      setRangeError(dateOrderMessage);
      toRef.current?.focus();
      return;
    }
    setRangeError(null);
    const params = new URLSearchParams();
    for (const [name, value] of data) {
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
      aria-label="Filter the audit log"
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-x-3 gap-y-4"
    >
      {carried.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Field label="Search the log" className="min-w-0 flex-[1_1_16rem]">
        <Input
          type="search"
          name={LIST_PARAMS.q}
          defaultValue={values[LIST_PARAMS.q] ?? ""}
          placeholder="Name or email of who acted or who it was about"
          maxLength={LIST_SEARCH_MAX_LENGTH}
          enterKeyHint="search"
          autoComplete="off"
          startIcon={<Search {...ICON_PROPS} className="size-4" />}
          className={CONTROL_CLASSES}
        />
      </Field>
      <Field label="Action" className={SELECT_FIELD_CLASSES}>
        <Select name="action" defaultValue={values.action ?? ""} className={CONTROL_CLASSES}>
          <option value="">All actions</option>
          {actionGroups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      <Field label="Outcome" className={SELECT_FIELD_CLASSES}>
        <Select name="outcome" defaultValue={values.outcome ?? ""} className={CONTROL_CLASSES}>
          <option value="">Done or refused</option>
          {outcomeOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Target" className={SELECT_FIELD_CLASSES}>
        <Select name="target" defaultValue={values.target ?? ""} className={CONTROL_CLASSES}>
          <option value="">Anything</option>
          {targetOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="From" className={DATE_FIELD_CLASSES}>
        <Input type="date" name="from" defaultValue={values.from ?? ""} className={CONTROL_CLASSES} />
      </Field>
      <Field label="To" className={DATE_FIELD_CLASSES}>
        <Input
          ref={toRef}
          type="date"
          name="to"
          defaultValue={values.to ?? ""}
          aria-invalid={rangeError ? true : undefined}
          aria-describedby={rangeError ? rangeErrorId : undefined}
          className={CONTROL_CLASSES}
        />
      </Field>
      <Button type="submit" variant="secondary" size="sm" isLoading={isPending} isMagnetic={false}>
        Apply
      </Button>
      {rangeError ? (
        // A line of its own under the controls (Field's error markup), so the fields stay in a row.
        <p id={rangeErrorId} className="flex basis-full items-start gap-2 text-caption text-error">
          <AlertCircle {...ICON_PROPS} className="mt-px size-4 shrink-0" />
          <span>{rangeError}</span>
        </p>
      ) : null}
    </form>
  );
}
