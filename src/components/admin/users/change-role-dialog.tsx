"use client";

import { useId, useRef, useState } from "react";

import { changeUserRoleAction } from "@/actions/admin/users";
import { FormNotice, useActionForm } from "@/components/account/form-notice";
import { PasswordInput } from "@/components/account/password-input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { PASSWORD_MAX_LENGTH } from "@/lib/validation/account";
import { USER_FIELDS } from "@/lib/validation/admin/users";
import type { RoleChangeChoice } from "@/server/admin/access/accounts";
import type { FormState } from "@/types/action";

import { summarizeLabels } from "./user-format";

const CHANGED_FALLBACK_MESSAGE = "The role is changed.";
/** A select value for "No staff role" (the posted value is ""). */
const NO_ROLE_VALUE = "";

export interface ChangeRoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  /** "Lan Tran": the diff reads "Lan gains: …". */
  name: string;
  firstName: string;
  /** The role the sheet showed; posted as `expectedRoleId`, so a change made meanwhile is refused. */
  currentRoleId: string | null;
  choices: readonly RoleChangeChoice[];
  onChanged: (message: string) => void;
}

function valueOf(choice: Pick<RoleChangeChoice, "id">): string {
  return choice.id ?? NO_ROLE_VALUE;
}

/** What the chosen role gives and takes, in the dialog's words (spec 5.6). */
function DiffNote({ choice, firstName }: { choice: RoleChangeChoice; firstName: string }) {
  if (choice.isCurrent) return <p className="text-small text-fg-muted">{firstName} holds this role now.</p>;
  return (
    <div aria-live="polite" className="flex flex-col gap-2 text-small">
      {choice.losses.length > 0 ? (
        <p>
          <span className="font-medium text-fg">{firstName} loses:</span>{" "}
          <span className="text-fg-muted">{summarizeLabels(choice.losses)}.</span> {firstName} is signed out everywhere.
        </p>
      ) : null}
      {choice.gains.length > 0 ? (
        <p>
          <span className="font-medium text-fg">{firstName} gains:</span>{" "}
          <span className="text-fg-muted">{summarizeLabels(choice.gains)}.</span> It applies on their next page load.
        </p>
      ) : null}
      {choice.losses.length === 0 && choice.gains.length === 0 ? (
        <p className="text-fg-muted">Their permissions stay the same.</p>
      ) : null}
    </div>
  );
}

/**
 * Change an account's role in a dialog: every role is listed, the ones the actor may not hand out
 * disabled with the reason, plus "No staff role". The choice shows what the account gains and loses
 * and, when it raises access or touches the Owner role, asks for the actor's password. Remount it for
 * every opening, so each one starts from the role the sheet shows.
 */
export function ChangeRoleDialog({
  open,
  onOpenChange,
  userId,
  name,
  firstName,
  currentRoleId,
  choices,
  onChanged,
}: ChangeRoleDialogProps) {
  const formId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const firstOther = choices.find((choice) => !choice.isCurrent && choice.blockedReason === null);
  const [selected, setSelected] = useState<string>(firstOther ? valueOf(firstOther) : valueOf({ id: currentRoleId }));
  const choice = choices.find((candidate) => valueOf(candidate) === selected) ?? choices[0];
  const action = async (previous: FormState, formData: FormData): Promise<FormState> => {
    const next = await changeUserRoleAction(previous, formData);
    if (next.status === "success") onChanged(next.message ?? CHANGED_FALLBACK_MESSAGE);
    return next;
  };
  const { state, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } = useActionForm(action);
  const canSave = choice !== undefined && !choice.isCurrent && choice.blockedReason === null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      title={`Change ${name}'s role`}
      description="A role is a set of permissions. Losing permissions signs them out everywhere; gaining them applies on their next page load."
      size="md"
      initialFocusRef={selectRef}
      footer={
        <>
          <Button variant="secondary" size="sm" isMagnetic={false} disabled={isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={formId} size="sm" isMagnetic={false} isLoading={isPending} disabled={!canSave}>
            Change role
          </Button>
        </>
      }
    >
      <form id={formId} ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <input type="hidden" name={USER_FIELDS.userId} value={userId} />
        <input type="hidden" name={USER_FIELDS.expectedRoleId} value={currentRoleId ?? ""} />
        <Field label="Role" error={fieldError(USER_FIELDS.roleId)} hint={choice?.blockedReason ?? choice?.summary}>
          <Select
            ref={selectRef}
            name={USER_FIELDS.roleId}
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
          >
            {choices.map((option) => (
              <option key={valueOf(option)} value={valueOf(option)} disabled={!option.isCurrent && option.blockedReason !== null}>
                {option.name}
                {option.isCurrent ? " (now)" : option.blockedReason ? ` — ${option.blockedReason}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        {choice ? <DiffNote choice={choice} firstName={firstName} /> : null}
        {choice?.stepUp ? (
          <Field label="Your password" hint="Raising access needs your own password." error={fieldError(USER_FIELDS.currentPassword)}>
            <PasswordInput name={USER_FIELDS.currentPassword} autoComplete="current-password" maxLength={PASSWORD_MAX_LENGTH} />
          </Field>
        ) : null}
        {state.status === "error" && noticeMessage ? (
          <FormNotice ref={noticeRef} tone="error">
            {noticeMessage}
          </FormNotice>
        ) : null}
      </form>
    </Dialog>
  );
}
