"use client";

import { AlertCircle } from "lucide-react";
import { createContext, useContext, useId, type AriaAttributes, type ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

interface FieldContextValue {
  controlId: string;
  describedBy: string | undefined;
  isInvalid: boolean;
  isRequired: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

export interface FieldControlProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: AriaAttributes["aria-invalid"];
  required?: boolean;
}

function joinIds(...ids: Array<string | undefined>): string | undefined {
  const joined = ids.filter(Boolean).join(" ");
  return joined === "" ? undefined : joined;
}

/**
 * Connects a control to the Field around it: id (for the label), aria-describedby (hint + error),
 * aria-invalid and required. Values passed to the control itself win. Outside a Field it returns
 * the control's own props unchanged.
 */
export function useFieldControlProps(own: FieldControlProps): FieldControlProps {
  const field = useContext(FieldContext);
  if (!field) return own;
  return {
    id: own.id ?? field.controlId,
    "aria-describedby": joinIds(field.describedBy, own["aria-describedby"]),
    "aria-invalid": own["aria-invalid"] ?? (field.isInvalid || undefined),
    required: own.required ?? (field.isRequired || undefined),
  };
}

export interface FieldProps {
  label: ReactNode;
  /** Help that stays visible ("We send the receipt here"). */
  hint?: ReactNode;
  /** Validation message from the server or the browser; marks the control aria-invalid. */
  error?: string | null;
  isRequired?: boolean;
  /** Shows "Optional" beside the label. Mark the optional fields, not the required ones. */
  isOptional?: boolean;
  /** Label for screen readers only, when a visible icon and placeholder already say it (search). */
  isLabelHidden?: boolean;
  className?: string;
  /** One control: Input, Textarea, Select or QuantityStepper. */
  children: ReactNode;
}

/** Label, control, error and hint, wired together. Errors render under their field, never in a toast. */
export function Field({
  label,
  hint,
  error,
  isRequired = false,
  isOptional = false,
  isLabelHidden = false,
  className,
  children,
}: FieldProps) {
  const baseId = useId();
  const controlId = `${baseId}-control`;
  const hintId = hint ? `${baseId}-hint` : undefined;
  const errorId = error ? `${baseId}-error` : undefined;
  const value: FieldContextValue = {
    controlId,
    describedBy: joinIds(errorId, hintId),
    isInvalid: Boolean(error),
    isRequired,
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label
        htmlFor={controlId}
        className={cn(
          "flex items-baseline justify-between gap-4 text-small font-medium text-fg",
          isLabelHidden && "sr-only",
        )}
      >
        <span>{label}</span>
        {isOptional ? <span className="type-label text-fg-muted">Optional</span> : null}
      </label>
      <FieldContext value={value}>{children}</FieldContext>
      {error ? (
        <p id={errorId} className="flex items-start gap-2 text-caption text-error">
          <AlertCircle {...ICON_PROPS} className="mt-px size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="text-caption text-fg-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
