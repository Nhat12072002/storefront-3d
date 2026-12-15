"use client";

import { useState } from "react";

import { NEW_PASSWORD_HINT, PasswordInput } from "@/components/account/password-input";
import { Field } from "@/components/ui/field";
import { RadioCard, RadioGroup } from "@/components/ui/radio";
import { PASSWORD_MAX_LENGTH } from "@/lib/validation/account";
import { USER_FIELDS, type PasswordMode } from "@/lib/validation/admin/users";

export const PASSWORD_HANDOVER_HINT =
  "No email is sent: hand it over yourself. Staff must choose their own password before the admin opens.";

export interface PasswordChoiceProps {
  /** The fields' errors, by name. */
  fieldError: (name: string) => string | undefined;
  /** Disables the choice while the form is sent. */
  isDisabled?: boolean;
}

/**
 * How a password set by staff is chosen: generated (the default, shown once afterwards) or typed
 * twice. Posts `passwordMode`, and `password` with `passwordConfirm` when typed. Typed values are
 * never echoed back by the server: a refused attempt keeps them only because the form is not reset.
 */
export function PasswordChoice({ fieldError, isDisabled = false }: PasswordChoiceProps) {
  const [mode, setMode] = useState<PasswordMode>("generate");
  const modeError = fieldError(USER_FIELDS.passwordMode);
  return (
    <div className="flex flex-col gap-6">
      <RadioGroup legend="Password" isLegendHidden error={modeError}>
        <div className="grid gap-2 md:grid-cols-2">
          <RadioCard
            name={USER_FIELDS.passwordMode}
            value="generate"
            checked={mode === "generate"}
            onChange={() => setMode("generate")}
            disabled={isDisabled}
            title="Generate a password (recommended)"
            description="Twenty characters, shown to you once."
          />
          <RadioCard
            name={USER_FIELDS.passwordMode}
            value="type"
            checked={mode === "type"}
            onChange={() => setMode("type")}
            disabled={isDisabled}
            title="Type a password"
            description="You will know it until they change it."
          />
        </div>
      </RadioGroup>
      {mode === "type" ? (
        <div className="grid gap-x-gutter gap-y-6 sm:grid-cols-2">
          <Field label="New password" isRequired hint={NEW_PASSWORD_HINT} error={fieldError(USER_FIELDS.password)}>
            <PasswordInput name={USER_FIELDS.password} autoComplete="new-password" maxLength={PASSWORD_MAX_LENGTH} />
          </Field>
          <Field label="Type it again" isRequired error={fieldError(USER_FIELDS.passwordConfirm)}>
            <PasswordInput name={USER_FIELDS.passwordConfirm} autoComplete="new-password" maxLength={PASSWORD_MAX_LENGTH} />
          </Field>
        </div>
      ) : null}
      <p className="text-caption text-fg-muted">{PASSWORD_HANDOVER_HINT}</p>
    </div>
  );
}
