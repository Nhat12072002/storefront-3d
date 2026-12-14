"use client";

import { useEffect, useRef } from "react";

import { PasswordInput } from "@/components/account/password-input";
import { formatCountNoun, type CountNoun } from "@/components/admin/kit/format";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { PERMISSIONS } from "@/domain/access/permissions";
import { PASSWORD_MAX_LENGTH } from "@/lib/validation/account";
import { ROLE_FIELDS } from "@/lib/validation/admin/roles";

import type { AreaChange, RoleReview } from "./role-editor-state";
import { SensitivityLabels } from "./role-format";

const ACCOUNT_NOUN: CountNoun = { one: "account", other: "accounts" };
const PERMISSION_NOUN: CountNoun = { one: "permission", other: "permissions" };

/** Added or removed keys, area by area, money and access first. */
function ChangeList({ title, groups, count }: { title: string; groups: AreaChange[]; count: number }) {
  if (groups.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="type-label text-fg-muted">
        {title} · {formatCountNoun(count, PERMISSION_NOUN)}
      </h3>
      <ul className="flex flex-col">
        {groups.map((group) => (
          <li key={group.area} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-2 border-t border-line py-2 first:border-t-0">
            <span className="type-label type-figure text-fg-muted">{group.number}</span>
            <span className="flex flex-col gap-1">
              <span className="text-small font-medium text-fg">{group.label}</span>
              {group.keys.map((key) => (
                <span key={key} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-fg-muted">
                  <span>{PERMISSIONS[key].label}</span>
                  <SensitivityLabels
                    sensitivity={PERMISSIONS[key].sensitivity.filter((tag) => tag === "money" || tag === "access")}
                  />
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface RoleReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The name as it will be saved. */
  roleName: string;
  review: RoleReview;
  memberCount: number;
  isPending: boolean;
  password: string;
  onPasswordChange: (password: string) => void;
  /** The server's word on the password: wrong, or missing. */
  passwordError?: string;
}

/**
 * "Review changes" before a role is saved: what it gains and loses, area by area with money and access
 * first, how many accounts it reaches, and the actor's own password when it gains anything. Render it
 * inside the role's <form>: its Save submits that form, with the password field in it.
 */
export function RoleReviewDialog({
  open,
  onOpenChange,
  roleName,
  review,
  memberCount,
  isPending,
  password,
  onPasswordChange,
  passwordError,
}: RoleReviewDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // A wrong password keeps the dialog open: the field is the next thing to fix.
  useEffect(() => {
    if (open && passwordError) passwordRef.current?.focus();
  }, [open, passwordError]);

  const reach =
    memberCount > 0
      ? `Affects ${formatCountNoun(memberCount, ACCOUNT_NOUN)}. Their next page load uses the new permissions.`
      : "No account holds this role yet.";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      title={`Review changes to ${roleName}`}
      description={reach}
      size="md"
      initialFocusRef={review.needsPassword ? passwordRef : cancelRef}
      footer={
        <>
          <Button
            ref={cancelRef}
            type="button"
            variant="secondary"
            size="sm"
            isMagnetic={false}
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            Keep editing
          </Button>
          <Button type="submit" size="sm" isMagnetic={false} isLoading={isPending}>
            Save role
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {review.name || review.descriptionChanged ? (
          <ul className="flex flex-col gap-1 text-small text-fg">
            {review.name ? (
              <li>
                Renamed from <span className="font-medium">{review.name.from}</span> to{" "}
                <span className="font-medium">{review.name.to}</span>.
              </li>
            ) : null}
            {review.descriptionChanged ? <li>The description changes.</li> : null}
          </ul>
        ) : null}
        <ChangeList title="Added" groups={review.added} count={review.addedCount} />
        <ChangeList title="Removed" groups={review.removed} count={review.removedCount} />
        {review.needsPassword ? (
          <Field label="Your password" hint="Adding permissions needs your own password." error={passwordError}>
            <PasswordInput
              ref={passwordRef}
              name={ROLE_FIELDS.currentPassword}
              value={password}
              onChange={(event) => onPasswordChange(event.target.value)}
              autoComplete="current-password"
              maxLength={PASSWORD_MAX_LENGTH}
              disabled={isPending}
            />
          </Field>
        ) : null}
      </div>
    </Dialog>
  );
}
