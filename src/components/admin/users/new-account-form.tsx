"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createUserAction } from "@/actions/admin/users";
import { FormNotice, useActionForm } from "@/components/account/form-notice";
import { PasswordInput } from "@/components/account/password-input";
import { AdminFormSection } from "@/components/admin/kit/admin-form-section";
import { AdminSaveBar } from "@/components/admin/kit/admin-save-bar";
import { OneTimeSecretDialog } from "@/components/admin/kit/one-time-secret-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioCard, RadioGroup } from "@/components/ui/radio";
import { Select } from "@/components/ui/select";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH } from "@/lib/validation/account";
import { USER_FIELDS } from "@/lib/validation/admin/users";
import { EMAIL_MAX_LENGTH } from "@/lib/validation/email";
import type { UserFormOptions } from "@/server/admin/access/users-read";
import type { FormState } from "@/types/action";

import { PasswordChoice } from "./password-choice";

type AccountKind = "customer" | "staff";

/** The account the form just made with a generated password: shown once, then its sheet opens. */
interface CreatedWithSecret {
  userId: string;
  holderName: string;
  password: string;
}

function readName(formData: FormData): string {
  const part = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  return `${part(USER_FIELDS.firstName)} ${part(USER_FIELDS.lastName)}`.trim();
}

export interface NewAccountFormProps {
  options: UserFormOptions;
}

/**
 * The add-account form (spec 5.4): the person, their access (customer, or staff with a role the actor
 * may hand out), how the first password is set, and the actor's own password when the account is
 * staff. A generated password comes back once and shows in OneTimeSecretDialog; it never enters the
 * form's state. "Done" opens the new account's sheet. A typed password opens it at once.
 */
export function NewAccountForm({ options }: NewAccountFormProps) {
  const router = useRouter();
  const { roles, canAssignRole, canCreateRole, preselectedRoleId } = options;
  const firstAssignable = roles.find((role) => role.blockedReason === null);
  const [kind, setKind] = useState<AccountKind>(preselectedRoleId ? "staff" : "customer");
  const [roleId, setRoleId] = useState(preselectedRoleId ?? firstAssignable?.id ?? "");
  const [created, setCreated] = useState<CreatedWithSecret | null>(null);
  const role = roles.find((candidate) => candidate.id === roleId);
  const isStaff = canAssignRole && kind === "staff";

  const action = async (previous: FormState, formData: FormData): Promise<FormState> => {
    const next = await createUserAction(previous, formData);
    const answer = next.data;
    if (next.status === "success" && answer?.password) {
      setCreated({ userId: answer.userId, holderName: readName(formData), password: answer.password });
    }
    // The password stays out of the form's state: only the answer's words and echoed values remain.
    return { status: next.status, message: next.message, fieldErrors: next.fieldErrors, values: next.values };
  };
  const { state, values, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage, dismiss } =
    useActionForm(action);
  const valueOf = (name: string) => values[name] ?? "";

  let section = 0;
  const nextIndex = () => ++section;

  return (
    <>
      <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col">
        <div className="flex flex-col gap-10 xl:gap-12">
          <AdminFormSection
            index={nextIndex()}
            id="user-new-person"
            title="Person"
            description="Their name and the email they sign in with."
          >
            <div className="grid gap-x-gutter gap-y-6 sm:grid-cols-2">
              <Field label="First name" isRequired error={fieldError(USER_FIELDS.firstName)}>
                <Input
                  name={USER_FIELDS.firstName}
                  defaultValue={valueOf(USER_FIELDS.firstName)}
                  maxLength={NAME_MAX_LENGTH}
                  autoComplete="off"
                />
              </Field>
              <Field label="Last name" isRequired error={fieldError(USER_FIELDS.lastName)}>
                <Input
                  name={USER_FIELDS.lastName}
                  defaultValue={valueOf(USER_FIELDS.lastName)}
                  maxLength={NAME_MAX_LENGTH}
                  autoComplete="off"
                />
              </Field>
            </div>
            <Field label="Email" isRequired error={fieldError(USER_FIELDS.email)}>
              <Input
                name={USER_FIELDS.email}
                type="email"
                defaultValue={valueOf(USER_FIELDS.email)}
                maxLength={EMAIL_MAX_LENGTH}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
          </AdminFormSection>

          {canAssignRole ? (
            <AdminFormSection
              index={nextIndex()}
              id="user-new-access"
              title="Access"
              description="A customer shops in the store. Staff also open the admin, with what their role allows."
            >
              <RadioGroup legend="Kind of account" isLegendHidden>
                <div className="grid gap-2 md:grid-cols-2">
                  <RadioCard
                    name="kind"
                    value="customer"
                    checked={kind === "customer"}
                    onChange={() => setKind("customer")}
                    title="Customer account"
                    description="Shops in the store. No admin."
                  />
                  <RadioCard
                    name="kind"
                    value="staff"
                    checked={kind === "staff"}
                    onChange={() => setKind("staff")}
                    disabled={!firstAssignable}
                    title="Staff account"
                    description={firstAssignable ? "Opens the admin with a role." : "No role sits below your access."}
                  />
                </div>
              </RadioGroup>
              {isStaff ? (
                <div className="flex flex-col gap-3">
                  <Field
                    label="Role"
                    isRequired
                    error={fieldError(USER_FIELDS.roleId)}
                    hint={role ? `${role.description ? `${role.description} ` : ""}${role.countLabel}.` : undefined}
                  >
                    <Select value={roleId} onChange={(event) => setRoleId(event.target.value)}>
                      {roles.map((option) => (
                        <option key={option.id} value={option.id} disabled={option.blockedReason !== null}>
                          {option.name}
                          {option.blockedReason ? ` — ${option.blockedReason}` : ""}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {canCreateRole ? (
                    <p className="flex flex-col gap-1 text-caption text-fg-muted">
                      <TextLink href={routes.adminRoleNewForAccount()} variant="standalone" className="self-start text-small">
                        New role
                      </TextLink>
                      <span>Opens the role editor; come back here to finish the account.</span>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </AdminFormSection>
          ) : null}
          <input type="hidden" name={USER_FIELDS.roleId} value={isStaff ? roleId : ""} />

          <AdminFormSection
            index={nextIndex()}
            id="user-new-password"
            title="Password"
            description="Their first password. Whoever holds the account chooses their own at the first sign-in."
          >
            <PasswordChoice fieldError={fieldError} isDisabled={isPending} />
          </AdminFormSection>

          {isStaff ? (
            <AdminFormSection
              index={nextIndex()}
              id="user-new-confirm"
              title="Confirm it's you"
              description="Giving someone staff access needs your own password."
            >
              <Field label="Your password" isRequired error={fieldError(USER_FIELDS.currentPassword)}>
                <PasswordInput name={USER_FIELDS.currentPassword} autoComplete="current-password" maxLength={PASSWORD_MAX_LENGTH} />
              </Field>
            </AdminFormSection>
          ) : null}
        </div>
        {state.status === "error" && noticeMessage ? (
          <FormNotice ref={noticeRef} tone="error" className="mt-10">
            {noticeMessage}
          </FormNotice>
        ) : null}
        <AdminSaveBar saveLabel="Create account" isPending={isPending} cancelHref={routes.adminUsers()} />
      </form>
      <OneTimeSecretDialog
        secret={created?.password ?? null}
        holderName={created?.holderName ?? ""}
        title="The account is created"
        onDone={() => {
          const userId = created?.userId;
          setCreated(null);
          dismiss();
          if (userId) router.push(routes.adminUser(userId));
        }}
      />
    </>
  );
}
