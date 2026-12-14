"use client";

import { AlertCircle, Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { AdminFormSection } from "@/components/admin/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn, padFigure } from "@/lib/utils";

import { LOCKED_CONTROL_CLASSES } from "./locked-note";
import { lockedTextProps, useSectionLock, type FieldErrorOf, type SectionLock, type SheetSectionProps } from "./sheet-context";
import { SectionLockNote } from "./sheet-sections";

interface RowField {
  name: string;
  label: string;
  maxLength: number;
  isLong?: boolean;
}

interface EditorRow {
  /** Stable across adds and removals, so each row keeps what was typed in it. */
  key: number;
  values: Readonly<Record<string, string>>;
}

/** Row number, the fields, the remove button. The number and the button sit level with the first 52 px control. */
const ROW_GRID = "grid grid-cols-[2rem_minmax(0,1fr)_2.75rem] items-start gap-x-3";

interface RowCellProps {
  id: string;
  field: RowField;
  name: string;
  defaultValue: string;
  error: string | undefined;
  /** Columns layout: the heads name the fields from md, so the label is for screen readers there. */
  isLabelHiddenFromMd: boolean;
  lock: SectionLock | null;
}

function RowCell({ id, field, name, defaultValue, error, isLabelHiddenFromMd, lock }: RowCellProps) {
  const errorId = `${id}-error`;
  const describedBy = [error ? errorId : undefined, lock?.id].filter(Boolean).join(" ");
  const control = {
    id,
    name,
    defaultValue,
    maxLength: field.maxLength,
    readOnly: lock !== null,
    className: lock ? LOCKED_CONTROL_CLASSES : undefined,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy === "" ? undefined : describedBy,
  };
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={cn("text-caption text-fg-muted", isLabelHiddenFromMd && "md:sr-only")}>
        {field.label}
      </label>
      {field.isLong ? <Textarea {...control} rows={3} /> : <Input {...control} autoComplete="off" />}
      {error ? (
        <p id={errorId} className="flex items-start gap-2 text-caption text-error">
          <AlertCircle {...ICON_PROPS} className="mt-px size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

interface RowEditorProps {
  /** The table the rows post to: "specs" posts specs.group, specs.label… once per row. */
  table: string;
  legend: string;
  /** One row, in sentence case: "Specification". */
  rowNoun: string;
  fields: readonly RowField[];
  initialRows: ReadonlyArray<Readonly<Record<string, string>>>;
  maxRows: number;
  fieldError: FieldErrorOf;
  /**
   * The grid of a row's fields from md: one line per row under column heads (specifications). Without
   * it the fields stack, each with its label (questions and answers).
   */
  columnsClassName?: string;
  /** The role may not change the list: the rows are read only and nothing is added or removed. */
  lock: SectionLock | null;
}

/**
 * Rows of a list the page prints, added and removed in place. Every row posts its fields under the
 * table's names in order; a row left blank is dropped by the save. A new row takes the focus;
 * removing one hands it to the add button, so the keyboard never lands on nothing. Under a lock the
 * rows still post as they are, and the add and remove buttons are gone.
 */
function RowEditor({ table, legend, rowNoun, fields, initialRows, maxRows, fieldError, columnsClassName, lock }: RowEditorProps) {
  const baseId = useId();
  const [rows, setRows] = useState<EditorRow[]>(() => initialRows.map((values, key) => ({ key, values })));
  const nextKeyRef = useRef(initialRows.length);
  const listRef = useRef<HTMLOListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const noun = rowNoun.toLowerCase();
  const isColumns = columnsClassName !== undefined;

  const addRow = () => {
    const key = nextKeyRef.current++;
    flushSync(() => setRows((current) => [...current, { key, values: {} }]));
    listRef.current?.querySelector<HTMLElement>(`[data-row="${key}"] :is(input, textarea)`)?.focus();
  };

  const removeRow = (key: number) => {
    addRef.current?.focus();
    setRows((current) => current.filter((row) => row.key !== key));
  };

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-2 text-small font-medium text-fg">{legend}</legend>
      {rows.length === 0 ? <p className="text-small text-fg-muted">None yet.</p> : null}
      {isColumns && rows.length > 0 ? (
        <div aria-hidden="true" className={cn(ROW_GRID, "max-md:hidden border-b border-line-strong pb-2 type-label text-fg-muted")}>
          <span>No.</span>
          <span className={cn("grid gap-3", columnsClassName)}>
            {fields.map((field) => (
              <span key={field.name}>{field.label}</span>
            ))}
          </span>
        </div>
      ) : null}
      <ol ref={listRef} className="flex flex-col">
        {rows.map((row, position) => (
          <li key={row.key} data-row={row.key} className="border-b border-line py-3">
            <fieldset className={ROW_GRID}>
              <legend className="sr-only">{`${rowNoun} ${padFigure(position + 1)}`}</legend>
              <span aria-hidden="true" className={cn("type-label type-figure pt-11 text-fg-muted", isColumns && "md:pt-4.5")}>
                {padFigure(position + 1)}
              </span>
              <div className={cn("grid min-w-0 gap-3", columnsClassName)}>
                {fields.map((field) => (
                  <RowCell
                    key={field.name}
                    id={`${baseId}-${row.key}-${field.name}`}
                    field={field}
                    name={`${table}.${field.name}`}
                    defaultValue={row.values[field.name] ?? ""}
                    error={fieldError(`${table}.${position}.${field.name}`)}
                    isLabelHiddenFromMd={isColumns}
                    lock={lock}
                  />
                ))}
              </div>
              {lock ? null : (
                <IconButton
                  label={`Remove ${noun} ${padFigure(position + 1)}`}
                  icon={<Trash2 {...ICON_PROPS} className="size-4" />}
                  onClick={() => removeRow(row.key)}
                  className={cn("mt-7", isColumns && "md:mt-1")}
                />
              )}
            </fieldset>
          </li>
        ))}
      </ol>
      {lock ? null : (
        <div>
          <Button
            ref={addRef}
            type="button"
            variant="ghost"
            size="sm"
            isMagnetic={false}
            iconStart={<Plus {...ICON_PROPS} className="size-4" />}
            disabled={rows.length >= maxRows}
            onClick={addRow}
          >
            {`Add a ${noun}`}
          </Button>
        </div>
      )}
    </fieldset>
  );
}

export function DetailsSection({ index, sheet, limits, fieldError }: SheetSectionProps) {
  const lock = useSectionLock(sheet.access.locks.content);
  const specRows = sheet.specs.map((spec) => ({ group: spec.group, label: spec.label, value: spec.value }));
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-details"
      title="Details"
      description="The numbered highlights beside the profile view, and the specification table, grouped by its first column."
    >
      <SectionLockNote lock={lock} />
      <Field
        label="Highlights"
        hint={`One per line, up to ${limits.maxHighlights}.`}
        error={fieldError("highlights")}
        isOptional
      >
        <Textarea name="highlights" defaultValue={sheet.highlights.join("\n")} rows={6} {...lockedTextProps(lock)} />
      </Field>
      <RowEditor
        table="specs"
        legend="Specifications"
        rowNoun="Specification"
        fields={[
          { name: "group", label: "Group", maxLength: limits.specGroup },
          { name: "label", label: "Property", maxLength: limits.specLabel },
          { name: "value", label: "Value", maxLength: limits.specValue },
        ]}
        initialRows={specRows}
        maxRows={limits.maxSpecs}
        fieldError={fieldError}
        columnsClassName="md:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.8fr)]"
        lock={lock}
      />
    </AdminFormSection>
  );
}

export function QuestionsSection({ index, sheet, limits, fieldError }: SheetSectionProps) {
  const lock = useSectionLock(sheet.access.locks.content);
  const faqRows = sheet.faqs.map((faq) => ({ question: faq.question, answer: faq.answer }));
  return (
    <AdminFormSection
      index={index}
      id="product-sheet-questions"
      title="Questions"
      description="Answers to what people ask before buying it, printed on its page."
    >
      <SectionLockNote lock={lock} />
      <RowEditor
        table="faqs"
        legend="Questions and answers"
        rowNoun="Question"
        fields={[
          { name: "question", label: "Question", maxLength: limits.faqQuestion },
          { name: "answer", label: "Answer", maxLength: limits.faqAnswer, isLong: true },
        ]}
        initialRows={faqRows}
        maxRows={limits.maxFaqs}
        fieldError={fieldError}
        lock={lock}
      />
    </AdminFormSection>
  );
}
