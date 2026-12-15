"use client";

import { Search, UserMinus, UserPlus } from "lucide-react";
import { startTransition, useActionState, useId, useRef, useState, type FormEvent } from "react";

import { changeUserRoleAction, searchRoleCandidatesAction } from "@/actions/admin/users";
import { FormNotice, formNoticeMessage, useActionForm } from "@/components/account/form-notice";
import { PasswordInput } from "@/components/account/password-input";
import { ConfirmDialog, type ConfirmDialogInput } from "@/components/admin/kit/confirm-dialog";
import { StatusBadge } from "@/components/admin/kit/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast-store";
import { PASSWORD_MAX_LENGTH } from "@/lib/validation/account";
import { MEMBER_SEARCH_MAX_LENGTH, USER_FIELDS } from "@/lib/validation/admin/users";
import type { RoleCandidateDTO } from "@/server/admin/access/users-read";
import { fail, IDLE_FORM_STATE, ok, type ActionResult, type FormState } from "@/types/action";

import { ACCOUNT_STATUS_LABELS, ACCOUNT_STATUS_TONES } from "./user-format";

const ADDED_FALLBACK_MESSAGE = "The role is given.";
const REMOVED_FALLBACK_MESSAGE = "The role is removed.";
const SEARCH_FIELD = "q";

export interface AddMemberButtonProps {
  roleId: string;
  roleName: string;
}

/**
 * "Add member" on a role's sheet: find an account by name or email, then give it this role. The
 * search offers only accounts the actor may act on; the change runs through the same action and the
 * same rules as the account sheet's role change, and asks for the actor's password when it raises
 * the account's access. Each opening starts clean.
 */
export function AddMemberButton({ roleId, roleName }: AddMemberButtonProps) {
  const [openCount, setOpenCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        isMagnetic={false}
        iconStart={<UserPlus {...ICON_PROPS} className="size-4" />}
        aria-haspopup="dialog"
        onClick={() => {
          setOpenCount((count) => count + 1);
          setIsOpen(true);
        }}
      >
        Add member
      </Button>
      <AddMemberDialog key={openCount} open={isOpen} onOpenChange={setIsOpen} roleId={roleId} roleName={roleName} />
    </>
  );
}

interface AddMemberDialogProps extends AddMemberButtonProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function CandidateRow({
  candidate,
  isChosen,
  onChoose,
  name,
}: {
  candidate: RoleCandidateDTO;
  isChosen: boolean;
  onChoose: () => void;
  name: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 border border-line-strong px-4 py-3 transition-colors duration-base hover:border-fg has-checked:border-accent-line has-checked:bg-accent-line/6">
      <input type="radio" name={name} checked={isChosen} onChange={onChoose} className="mt-1 size-4 shrink-0 accent-current" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-small font-medium text-fg">{candidate.name}</span>
        <span className="text-caption text-fg-muted wrap-anywhere">{candidate.email}</span>
        <span className="text-caption text-fg-muted">
          {candidate.currentRole ? `Now ${candidate.currentRole.name}` : "Customer"}
          {candidate.endsSessions ? ". Loses permissions: signed out everywhere" : ""}
        </span>
      </span>
      {candidate.status !== "active" ? (
        <StatusBadge tone={ACCOUNT_STATUS_TONES[candidate.status]}>{ACCOUNT_STATUS_LABELS[candidate.status]}</StatusBadge>
      ) : null}
    </label>
  );
}

function AddMemberDialog({ open, onOpenChange, roleId, roleName }: AddMemberDialogProps) {
  const searchFormId = useId();
  const assignFormId = useId();
  const choiceName = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [search, searchAction, isSearching] = useActionState<FormState<RoleCandidateDTO[]>, FormData>(
    searchRoleCandidatesAction.bind(null, roleId),
    IDLE_FORM_STATE,
  );
  const candidates = search.status === "success" ? (search.data ?? []) : [];
  const chosen = candidates.find((candidate) => candidate.id === chosenId) ?? null;

  const assign = async (previous: FormState, formData: FormData): Promise<FormState> => {
    const next = await changeUserRoleAction(previous, formData);
    if (next.status === "success") {
      onOpenChange(false);
      toast({ tone: "success", title: next.message ?? ADDED_FALLBACK_MESSAGE });
    }
    return next;
  };
  const { state, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } = useActionForm(assign);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSearching) return;
    const formData = new FormData(event.currentTarget);
    setChosenId(null);
    startTransition(() => searchAction(formData));
  };

  const searchError = search.status === "error" ? (search.fieldErrors?.[SEARCH_FIELD]?.[0] ?? undefined) : undefined;
  const searchNotice = search.status === "error" && !searchError ? formNoticeMessage(search) : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      title={`Add a member to ${roleName}`}
      description="Find an account by name or email and give it this role. It replaces any role the account holds now."
      size="md"
      initialFocusRef={searchRef}
      footer={
        <>
          <Button variant="secondary" size="sm" isMagnetic={false} disabled={isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={assignFormId} size="sm" isMagnetic={false} isLoading={isPending} disabled={!chosen}>
            Give role
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <form id={searchFormId} onSubmit={submitSearch} action={searchAction} role="search" noValidate className="flex items-end gap-3">
          <Field label="Name or email" error={searchError} className="min-w-0 flex-1">
            <Input
              ref={searchRef}
              name={SEARCH_FIELD}
              defaultValue={search.values?.[SEARCH_FIELD] ?? ""}
              maxLength={MEMBER_SEARCH_MAX_LENGTH}
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            isMagnetic={false}
            isLoading={isSearching}
            iconStart={<Search {...ICON_PROPS} className="size-4" />}
          >
            Search
          </Button>
        </form>
        {searchNotice ? <FormNotice tone="error">{searchNotice}</FormNotice> : null}

        {search.status === "success" ? (
          candidates.length === 0 ? (
            <p className="border border-dashed border-line-strong px-4 py-6 text-small text-fg-muted">
              No account you may give this role matches. Members already holding it are not listed.
            </p>
          ) : (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-small font-medium text-fg">Accounts found</legend>
              {candidates.map((candidate) => (
                <CandidateRow
                  key={candidate.id}
                  candidate={candidate}
                  name={choiceName}
                  isChosen={candidate.id === chosenId}
                  onChoose={() => setChosenId(candidate.id)}
                />
              ))}
            </fieldset>
          )
        ) : null}

        <form id={assignFormId} ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
          <input type="hidden" name={USER_FIELDS.userId} value={chosen?.id ?? ""} />
          <input type="hidden" name={USER_FIELDS.roleId} value={roleId} />
          <input type="hidden" name={USER_FIELDS.expectedRoleId} value={chosen?.currentRole?.id ?? ""} />
          {chosen?.stepUp ? (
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
      </div>
    </Dialog>
  );
}

export interface RemoveMemberButtonProps {
  roleId: string;
  roleName: string;
  member: { id: string; name: string };
  /** Removing the Owner role asks for the actor's password. */
  stepUp: boolean;
  /** Why it cannot be removed here, shown in place of the control; null when it can. */
  blockedReason: string | null;
}

/** The role change as a confirm dialog's action: no staff role, from this role. */
async function removeFromRole(roleId: string, userId: string, input: ConfirmDialogInput): Promise<ActionResult> {
  const formData = new FormData();
  formData.set(USER_FIELDS.userId, userId);
  formData.set(USER_FIELDS.roleId, "");
  formData.set(USER_FIELDS.expectedRoleId, roleId);
  formData.set(USER_FIELDS.currentPassword, input.password ?? "");
  const state = await changeUserRoleAction(IDLE_FORM_STATE, formData);
  if (state.status === "success") return ok(undefined, state.message ?? REMOVED_FALLBACK_MESSAGE);
  return fail("VALIDATION", state.message ?? "The role could not be removed.", state.fieldErrors);
}

/**
 * "Remove from role" for one member: the same role change as the account sheet's, to no staff role.
 * The account loses the role's permissions and is signed out everywhere.
 */
export function RemoveMemberButton({ roleId, roleName, member, stepUp, blockedReason }: RemoveMemberButtonProps) {
  if (blockedReason) return <span className="text-caption text-fg-muted">{blockedReason}</span>;
  return (
    <ConfirmDialog
      triggerLabel="Remove"
      triggerVariant="ghost"
      triggerIcon={<UserMinus {...ICON_PROPS} className="size-4" />}
      title={`Remove ${member.name} from ${roleName}?`}
      description={`${member.name} keeps the account as a customer, loses every permission of ${roleName} and is signed out everywhere.`}
      confirmLabel="Remove from role"
      confirmVariant="danger"
      withPassword={stepUp}
      action={(input) => removeFromRole(roleId, member.id, input)}
    />
  );
}
