"use client";

import { useReducer, useState, type FormEvent } from "react";

import { FormNotice, useActionForm, type FormStateAction } from "@/components/account/form-notice";
import { AdminFormSection, AdminSaveBar } from "@/components/admin/kit";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Permission } from "@/domain/access/permissions";
import {
  ROLE_DESCRIPTION_MAX_LENGTH,
  ROLE_FIELDS,
  ROLE_NAME_MAX_LENGTH,
  ROLE_NAME_MIN_LENGTH,
  normalizeRoleName,
} from "@/lib/validation/admin/roles";

import { initialEditorState, reviewChanges, roleEditorReducer } from "./role-editor-state";
import { RolePermissions } from "./role-permissions";
import { RoleReviewDialog } from "./role-review-dialog";

export interface RoleEditorProps {
  /** createRoleAction, or updateRoleAction bound to the role. */
  action: FormStateAction;
  /** A new role (blank or a duplicate) saves at once; a stored one goes through "Review changes". */
  isNew: boolean;
  /** What the sheet starts from: the stored role, or the new role's draft. */
  stored: { name: string; description: string; permissions: Permission[] };
  /** The stored version, posted back so a save in between is caught; 0 for a new role. */
  version: number;
  /** The role a duplicate copies, recorded with the new one. */
  fromRoleId?: string | null;
  /** "new-account" when the role was started from the add-account form. */
  returnTo?: string | null;
  /** The keys the actor holds: the others cannot be ticked. */
  grantable: Permission[];
  /** The role must end strictly below the actor's access (they are not an Owner). */
  mustStayBelow: boolean;
  /** Accounts holding the role, for the review's "Affects N accounts". */
  memberCount: number;
  /** Prefix of ids: unique per page instance. */
  idPrefix: string;
  /** "Create role", "Save role". */
  saveLabel: string;
  cancelHref: string;
}

/**
 * The role sheet's form: name and description, then the permissions in Basic or Detailed mode, with
 * what the set allows kept in view. Every rule is checked on the server again (roleSheetSchema, then
 * rank, the Owner role, the stored version and the name's uniqueness); each problem comes back under
 * its field. Saving a stored role first shows "Review changes", which asks for the actor's password
 * when the role gains a permission. After a save the sheet starts over from what was stored.
 */
export function RoleEditor({
  action,
  isNew,
  stored,
  version,
  fromRoleId = null,
  returnTo = null,
  grantable,
  mustStayBelow,
  memberCount,
  idPrefix,
  saveLabel,
  cancelHref,
}: RoleEditorProps) {
  const { state, isPending, formAction, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } = useActionForm(action);
  const [editor, dispatch] = useReducer(roleEditorReducer, stored.permissions, (keys) =>
    initialEditorState(keys, grantable),
  );
  const [name, setName] = useState(stored.name);
  const [description, setDescription] = useState(stored.description);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [shownVersion, setShownVersion] = useState(version);
  const [answeredState, setAnsweredState] = useState(state);

  // A save (or a reload that found a newer version) brings new stored values: start over from them.
  if (version !== shownVersion) {
    setShownVersion(version);
    dispatch({ type: "reset", keys: stored.permissions });
    setName(stored.name);
    setDescription(stored.description);
  }

  // Each answer clears the password; only a wrong or missing one keeps the review open to try again.
  if (state !== answeredState) {
    setAnsweredState(state);
    if (state.status !== "idle") {
      setPassword("");
      if (!fieldError(ROLE_FIELDS.currentPassword)) setIsReviewOpen(false);
    }
  }

  const review = reviewChanges(
    { name: stored.name, description: stored.description, keys: stored.permissions },
    { name: normalizeRoleName(name), description: description.trim(), keys: editor.keys },
  );

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (!isNew && review.hasChanges && !isReviewOpen) {
      event.preventDefault();
      setIsReviewOpen(true);
      return;
    }
    handleSubmit(event);
  };

  const closeReview = (open: boolean) => {
    if (open) return;
    setIsReviewOpen(false);
    setPassword("");
  };

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col">
      <div className="flex flex-col gap-10 xl:gap-12">
        <AdminFormSection
          index={1}
          id={`${idPrefix}-role`}
          title="Role"
          description="What the role select shows when staff are given it, and who it is for."
        >
          <Field
            label="Name"
            isRequired
            error={fieldError(ROLE_FIELDS.name)}
            hint={`${ROLE_NAME_MIN_LENGTH} to ${ROLE_NAME_MAX_LENGTH} characters, unlike any other role's.`}
          >
            <Input
              name={ROLE_FIELDS.name}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={ROLE_NAME_MAX_LENGTH}
              autoComplete="off"
            />
          </Field>
          <Field
            label="Description"
            isOptional
            error={fieldError(ROLE_FIELDS.description)}
            hint="One line on what its members do: Packs and ships orders and counts stock."
          >
            <Textarea
              name={ROLE_FIELDS.description}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={ROLE_DESCRIPTION_MAX_LENGTH}
              rows={2}
            />
          </Field>
        </AdminFormSection>
        <RolePermissions
          state={editor}
          dispatch={dispatch}
          index={2}
          idPrefix={idPrefix}
          mustStayBelow={mustStayBelow}
          error={fieldError(ROLE_FIELDS.permissions)}
        />
      </div>
      {/* The set as both modes hold it: what the form posts, closed under implication. */}
      {editor.keys.map((key) => (
        <input key={key} type="hidden" name={ROLE_FIELDS.permissions} value={key} />
      ))}
      <input type="hidden" name={ROLE_FIELDS.version} value={version} />
      <input type="hidden" name={ROLE_FIELDS.fromRoleId} value={fromRoleId ?? ""} />
      <input type="hidden" name={ROLE_FIELDS.returnTo} value={returnTo ?? ""} />
      {state.status !== "idle" && noticeMessage ? (
        <FormNotice ref={noticeRef} tone={state.status === "success" ? "success" : "error"} className="mt-10">
          {noticeMessage}
        </FormNotice>
      ) : null}
      <AdminSaveBar
        saveLabel={saveLabel}
        isPending={isPending}
        cancelHref={cancelHref}
        savedMarker={state.status === "success" ? state : null}
      />
      {isNew ? null : (
        <RoleReviewDialog
          open={isReviewOpen}
          onOpenChange={closeReview}
          roleName={normalizeRoleName(name) || stored.name}
          review={review}
          memberCount={memberCount}
          isPending={isPending}
          password={password}
          onPasswordChange={setPassword}
          passwordError={fieldError(ROLE_FIELDS.currentPassword)}
        />
      )}
    </form>
  );
}
