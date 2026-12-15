"use client";

import type { ReactNode } from "react";

import { LockedValues } from "@/components/admin/kit";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { FamilyParamField, ParamValue } from "@/lib/three/model-params";
import type { AdminOption } from "@/server/admin";

import { formatParamValue, humanizeToken } from "./labels";
import { lockedChoiceProps, type FieldErrorOf, type SectionLock } from "./sheet-context";

/** A family and its shape as the model fields hold them; a param left out takes its default. */
export interface ModelFieldsValue {
  family: string;
  params: Readonly<Record<string, ParamValue>>;
}

export interface ModelFieldsProps {
  families: readonly AdminOption[];
  /** Each family's shape parameters (AdminProductFormOptions.familyParams). */
  familyParams: Readonly<Record<string, readonly FamilyParamField[]>>;
  value: ModelFieldsValue;
  onChange: (value: ModelFieldsValue) => void;
  /** The model as saved: choosing its family again brings its shape back instead of the defaults. */
  saved?: ModelFieldsValue | null;
  /** Shown while no family is chosen ("Choose a family"); omitted, a family is always chosen. */
  placeholder?: string;
  familyHint?: ReactNode;
  fieldError: FieldErrorOf;
  /** The role may not change the model: every choice is disabled and posts its value from a hidden field. */
  lock?: SectionLock | null;
}

/** The value a param has in `params`, or its default. */
export function paramValueOf(field: FamilyParamField, params: ModelFieldsValue["params"]): ParamValue {
  return params[field.name] ?? field.defaultValue;
}

/** Whether two models draw the same shape: the same family, and every param equal once defaults fill in. */
export function isSameModel(
  first: ModelFieldsValue,
  second: ModelFieldsValue,
  familyParams: ModelFieldsProps["familyParams"],
): boolean {
  if (first.family !== second.family) return false;
  return (familyParams[first.family] ?? []).every(
    (field) => paramValueOf(field, first.params) === paramValueOf(field, second.params),
  );
}

/**
 * The 3D model's family and, under it, that family's shape: a select per choice, a switch per
 * on/off part, each starting at the family's default. The fields post `family` and
 * `params.<name>` ("params.cupShape"), which the catalogue actions read back. Choosing another family
 * swaps the shape fields for its own.
 */
export function ModelFields({
  families,
  familyParams,
  value,
  onChange,
  saved,
  placeholder,
  familyHint,
  fieldError,
  lock = null,
}: ModelFieldsProps) {
  const fields = familyParams[value.family] ?? [];
  const locked = lockedChoiceProps(lock);

  const chooseFamily = (family: string) => {
    onChange({ family, params: saved?.family === family ? saved.params : {} });
  };
  const setParam = (name: string, paramValue: ParamValue) => {
    onChange({ family: value.family, params: { ...value.params, [name]: paramValue } });
  };

  return (
    <>
      <Field label="Family" hint={familyHint} error={fieldError("family")} isRequired>
        <Select name="family" value={value.family} onChange={(event) => chooseFamily(event.target.value)} {...locked}>
          {placeholder ? <option value="">{placeholder}</option> : null}
          {families.map((family) => (
            <option key={family.value} value={family.value}>
              {family.label}
            </option>
          ))}
        </Select>
      </Field>
      {lock && value.family !== "" ? <LockedValues name="family" values={[value.family]} /> : null}
      {lock
        ? fields.map((field) => {
            const paramValue = paramValueOf(field, value.params);
            // A switch that is off posts nothing, as it would unlocked.
            if (paramValue === false) return null;
            const posted = paramValue === true ? "on" : String(paramValue);
            return <LockedValues key={field.name} name={`params.${field.name}`} values={[posted]} />;
          })
        : null}
      {fields.length > 0 ? (
        <fieldset className="flex min-w-0 flex-col gap-5">
          <legend className="mb-4 type-label text-fg-muted">Shape</legend>
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            {fields
              .filter((field) => field.kind === "choice")
              .map((field) => (
                <Field key={field.name} label={humanizeToken(field.name)} error={fieldError(`params.${field.name}`)}>
                  <Select
                    name={`params.${field.name}`}
                    value={String(paramValueOf(field, value.params))}
                    onChange={(event) => {
                      const option = field.options.find((candidate) => String(candidate) === event.target.value);
                      if (option !== undefined) setParam(field.name, option);
                    }}
                    className={field.options.every((option) => typeof option === "number") ? "type-figure" : undefined}
                    {...locked}
                  >
                    {field.options.map((option) => (
                      <option key={String(option)} value={String(option)}>
                        {formatParamValue(option)}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
          </div>
          {fields.some((field) => field.kind === "switch") ? (
            <div className="flex flex-wrap gap-x-8 gap-y-1">
              {fields
                .filter((field) => field.kind === "switch")
                .map((field) => (
                  <Switch
                    key={field.name}
                    name={`params.${field.name}`}
                    label={humanizeToken(field.name)}
                    checked={paramValueOf(field, value.params) === true}
                    onChange={(event) => setParam(field.name, event.target.checked)}
                    {...locked}
                  />
                ))}
            </div>
          ) : null}
        </fieldset>
      ) : null}
    </>
  );
}
