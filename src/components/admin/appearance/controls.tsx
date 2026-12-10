"use client";

import { useId, useState, type ReactNode } from "react";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { normalizeHex, type Hex } from "@/domain/appearance";
import { cn, padFigure } from "@/lib/utils";

/*
 * The editor's controls. Each one shows the token's current value and reports a valid new one;
 * what a person is still typing stays local until it is a value the schema accepts, so the preview
 * never draws a half-typed colour or a size of "1.".
 */

export interface EditorSectionProps {
  index: number;
  /** Id of the heading. Unique per page instance. */
  id: string;
  title: string;
  description?: ReactNode;
  /** Beside the title: a reset or generate button. */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A numbered group of controls under a hairline, sized for the editor's column. */
export function EditorSection({ index, id, title, description, actions, className, children }: EditorSectionProps) {
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-5 border-t border-line pt-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h3 id={id} className="flex items-baseline gap-3 text-body font-medium">
            <span className="type-label type-figure text-fg-muted">{padFigure(index)}</span>
            <span>{title}</span>
          </h3>
          {description ? <p className="max-w-[56ch] text-small text-fg-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export interface OptionItem<TValue extends string> {
  value: TValue;
  label: ReactNode;
  /** Drawn above the label: a swatch, a corner, a type sample. */
  visual?: ReactNode;
  /** Read after the label. */
  description?: ReactNode;
}

export interface OptionGroupProps<TValue extends string> {
  legend: ReactNode;
  /** A sentence under the legend. */
  hint?: ReactNode;
  name: string;
  /** Null when the tokens match none of the options (edited by hand). */
  value: TValue | null;
  options: readonly OptionItem<TValue>[];
  onChange: (value: TValue) => void;
  /** Columns from sm. */
  columns?: 2 | 3 | 4 | 6;
  isLegendHidden?: boolean;
  className?: string;
}

const COLUMNS: Record<NonNullable<OptionGroupProps<string>["columns"]>, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
  6: "grid-cols-3 sm:grid-cols-6",
};

/** Native radios drawn as tiles: arrow keys move between them, and each choice applies at once. */
export function OptionGroup<TValue extends string>({
  legend,
  hint,
  name,
  value,
  options,
  onChange,
  columns = 3,
  isLegendHidden = false,
  className,
}: OptionGroupProps<TValue>) {
  const hintId = useId();
  return (
    <fieldset aria-describedby={hint ? hintId : undefined} className={cn("flex min-w-0 flex-col gap-3", className)}>
      <legend className={cn("mb-1 text-small font-medium text-fg", isLegendHidden && "sr-only")}>{legend}</legend>
      {hint ? (
        <p id={hintId} className="-mt-1 text-caption text-fg-muted">
          {hint}
        </p>
      ) : null}
      <div className={cn("grid gap-2", COLUMNS[columns])}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "group relative flex min-h-11 cursor-pointer flex-col gap-2 rounded-xs border border-line-strong p-3 transition-[border-color,background-color] duration-base ease-standard",
              "hover:border-fg has-checked:border-accent-line has-checked:bg-accent-line/6",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.visual ? <span aria-hidden="true">{option.visual}</span> : null}
            <span className="flex items-center justify-between gap-2">
              <span className="text-small font-medium text-fg">{option.label}</span>
              <span
                aria-hidden="true"
                className="size-2 shrink-0 scale-0 rounded-full bg-accent-fill transition-transform duration-base ease-out group-has-checked:scale-100"
              />
            </span>
            {option.description ? <span className="text-caption text-fg-muted">{option.description}</span> : null}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const HEX_TYPING = /^#?[0-9a-f]{0,6}$/i;

export interface ColorInputProps {
  label: ReactNode;
  /** The token's name in the CSS, shown in mono under the label. */
  token?: string;
  value: Hex;
  onChange: (value: Hex) => void;
  hint?: ReactNode;
  className?: string;
}

/**
 * A colour as a native picker and its hex, side by side. The hex field takes "#2456d6" or
 * "2456d6"; until it is six digits it only changes its own text.
 */
export function ColorInput({ label, token, value, onChange, hint, className }: ColorInputProps) {
  const [text, setText] = useState<string>(value);
  const [shownValue, setShownValue] = useState<Hex>(value);
  const [isInvalid, setIsInvalid] = useState(false);

  // The token changed elsewhere (a template, undo): show it.
  if (value !== shownValue) {
    setShownValue(value);
    setText(value);
    setIsInvalid(false);
  }

  const commit = (raw: string) => {
    const hex = normalizeHex(raw);
    if (hex) {
      setIsInvalid(false);
      if (hex !== value) onChange(hex);
    }
    return hex;
  };

  return (
    <Field
      label={
        <span className="flex flex-col gap-0.5">
          <span>{label}</span>
          {token ? <span className="type-label text-fg-muted normal-case">{token}</span> : null}
        </span>
      }
      hint={hint}
      error={isInvalid ? "Use six hex digits, such as #2456d6." : null}
      className={className}
    >
      <div className="flex items-stretch gap-2">
        <input
          type="color"
          value={value}
          onChange={(event) => commit(event.target.value)}
          aria-label={typeof label === "string" ? `${label}, colour picker` : "Colour picker"}
          className="h-13 w-13 shrink-0 cursor-pointer rounded-field border border-line-strong bg-transparent p-1 [&::-moz-color-swatch]:rounded-[calc(var(--radius-field)-2px)] [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-[calc(var(--radius-field)-2px)] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
        />
        <Input
          value={text}
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={7}
          className="font-mono uppercase"
          onChange={(event) => {
            const next = event.target.value.trim();
            if (!HEX_TYPING.test(next)) return;
            setText(next);
            if (next.replace("#", "").length === 6) commit(next);
          }}
          onBlur={() => {
            const hex = commit(text);
            if (hex) setText(hex);
            else setIsInvalid(true);
          }}
        />
      </div>
    </Field>
  );
}

export interface NumberInputProps {
  label: ReactNode;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  /** After the number: "rem", "px", "ms", "%". */
  unit?: string;
  hint?: ReactNode;
  /** Only whole numbers. */
  isInteger?: boolean;
  isLabelHidden?: boolean;
  className?: string;
}

function formatInputNumber(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/**
 * A bounded number. Out-of-range or half-typed text stays in the field with a message; the token
 * keeps its last valid value until the text is one again.
 */
export function NumberInput({
  label,
  value,
  onChange,
  min,
  max,
  step,
  unit,
  hint,
  isInteger = false,
  isLabelHidden = false,
  className,
}: NumberInputProps) {
  const [text, setText] = useState(formatInputNumber(value));
  const [shownValue, setShownValue] = useState(value);

  if (value !== shownValue) {
    setShownValue(value);
    setText(formatInputNumber(value));
  }

  const parsed = text.trim() === "" ? Number.NaN : Number(text);
  const isValid = Number.isFinite(parsed) && parsed >= min && parsed <= max && (!isInteger || Number.isInteger(parsed));
  const range = `${formatInputNumber(min)}–${formatInputNumber(max)}${unit ? ` ${unit}` : ""}`;

  return (
    <Field
      label={label}
      hint={hint}
      error={isValid ? null : `Between ${range}${isInteger ? ", whole numbers" : ""}.`}
      isLabelHidden={isLabelHidden}
      className={className}
    >
      <Input
        type="number"
        inputMode="decimal"
        value={text}
        min={min}
        max={max}
        step={step}
        className="font-mono [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        endSlot={unit ? <span className="pointer-events-none pr-3 type-label text-fg-muted">{unit}</span> : undefined}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          const number = Number(next);
          if (next.trim() !== "" && Number.isFinite(number) && number >= min && number <= max && (!isInteger || Number.isInteger(number))) {
            setShownValue(number);
            onChange(number);
          }
        }}
        onBlur={() => {
          if (isValid) setText(formatInputNumber(parsed));
        }}
      />
    </Field>
  );
}

export interface RangeInputProps {
  label: ReactNode;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  /** The value as read out and printed: "1.2×", "40 %". */
  format: (value: number) => string;
  hint?: ReactNode;
  className?: string;
}

/** A slider with its value printed beside the label, for values judged by eye. */
export function RangeInput({ label, value, onChange, min, max, step, format, hint, className }: RangeInputProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-small font-medium text-fg">
          {label}
        </label>
        <output htmlFor={id} className="type-figure text-small text-fg-muted">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        aria-describedby={hint ? hintId : undefined}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-11 w-full cursor-pointer accent-[var(--color-accent-fill)]"
      />
      {hint ? (
        <p id={hintId} className="text-caption text-fg-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
