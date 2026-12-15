"use client";

import { Ban, KeyRound, LogOut, RotateCcw, Trash2, UserCog } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import {
  deleteUserAction,
  disableUserAction,
  enableUserAction,
  signOutUserEverywhereAction,
} from "@/actions/admin/users";
import { ConfirmDialog } from "@/components/admin/kit/confirm-dialog";
import { focusWhenSettled } from "@/components/admin/kit/focus";
import { OneTimeSecretDialog } from "@/components/admin/kit/one-time-secret-dialog";
import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { toast } from "@/components/ui/toast-store";
import { routes } from "@/config/routes";
import type { RoleChangeChoice } from "@/server/admin/access/accounts";
import type { UserAction, UserActionState } from "@/types/access";

import { ChangeRoleDialog } from "./change-role-dialog";
import { ResetPasswordDialog } from "./reset-password-dialog";

export interface UserActionsProps {
  userId: string;
  name: string;
  firstName: string;
  email: string;
  /** Decided on the server by the access rules: hidden, disabled with a reason, or enabled. */
  actions: Record<UserAction, UserActionState>;
  /** The role-change dialog's choices; null when the role cannot be changed here. */
  roleChoices: RoleChangeChoice[] | null;
  currentRoleId: string | null;
  orderCount: number;
  reviewCount: number;
  /** Lists that keep this email's subscriptions and messages, when the actor may open them. */
  keptLinks: { newsletter: string | null; messages: string | null };
  /** Where the focus goes when the control that had it is gone after a change. */
  focusId: string;
}

/** One action: the control, and under it what it does or why it is blocked. */
function ActionRow({ hint, hintId, children }: { hint: ReactNode; hintId: string; children: ReactNode }) {
  return (
    <li className="flex flex-col items-start gap-2 py-4 first:pt-0 last:pb-0">
      {children}
      <p id={hintId} className="max-w-[48ch] text-caption text-fg-muted">
        {hint}
      </p>
    </li>
  );
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function blockedReason(state: UserActionState): string | null {
  return state !== "hidden" && !state.enabled ? state.reason : null;
}

function needsStepUp(state: UserActionState): boolean {
  return state !== "hidden" && state.enabled && state.stepUp;
}

/** What deleting removes and what it leaves: the dialog's body. */
function DeleteSummary({ orderCount, reviewCount, keptLinks }: Pick<UserActionsProps, "orderCount" | "reviewCount" | "keptLinks">) {
  return (
    <div className="flex flex-col gap-3 text-small">
      <p>
        <span className="font-medium text-fg">Deleted:</span>{" "}
        <span className="text-fg-muted">the account, its sessions, addresses, cart, wishlist, reset links and appearance draft.</span>
      </p>
      <p>
        <span className="font-medium text-fg">Kept:</span>{" "}
        <span className="text-fg-muted">
          {plural(orderCount, "order")} and {plural(reviewCount, "review")}, no longer linked to anyone, and the newsletter
          subscriptions and messages stored under the email.
        </span>
      </p>
      {keptLinks.newsletter || keptLinks.messages ? (
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          {keptLinks.newsletter ? <TextLink href={keptLinks.newsletter}>Subscriptions</TextLink> : null}
          {keptLinks.messages ? <TextLink href={keptLinks.messages}>Messages</TextLink> : null}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The account sheet's actions. Each one shows only with its permission, and the access rules decide on
 * the server whether it is enabled; a blocked one stays visible, disabled, with the reason under it.
 * Changes that need the actor's password ask for it in their dialog. After a change the page
 * re-renders, and the focus, if its control is gone, returns to the panel.
 */
export function UserActions(props: UserActionsProps) {
  const { userId, name, firstName, email, actions, roleChoices, currentRoleId, focusId } = props;
  const baseId = useId();
  const hintId = (action: UserAction) => `${baseId}-${action}-hint`;
  const [roleDialogKey, setRoleDialogKey] = useState(0);
  const [isRoleOpen, setIsRoleOpen] = useState(false);
  const [resetDialogKey, setResetDialogKey] = useState(0);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);

  const refocus = () => focusWhenSettled(() => document.getElementById(focusId), { onlyIfLost: true });
  const show = (action: UserAction) => actions[action] !== "hidden";

  const changeRole = actions.change_role;
  const disable = actions.disable;
  const enable = actions.enable;
  const reset = actions.reset_password;
  const signOut = actions.sign_out;
  const remove = actions.delete;

  return (
    <>
      <ul className="flex flex-col divide-y divide-line">
        {show("change_role") ? (
          <ActionRow hintId={hintId("change_role")} hint={blockedReason(changeRole) ?? "Give, change or remove their staff role."}>
            <Button
              variant="secondary"
              size="sm"
              isMagnetic={false}
              iconStart={<UserCog {...ICON_PROPS} className="size-4" />}
              aria-haspopup="dialog"
              aria-describedby={hintId("change_role")}
              disabled={blockedReason(changeRole) !== null || roleChoices === null}
              onClick={() => {
                setRoleDialogKey((key) => key + 1);
                setIsRoleOpen(true);
              }}
            >
              Change role
            </Button>
          </ActionRow>
        ) : null}
        {show("disable") ? (
          <ActionRow
            hintId={hintId("disable")}
            hint={blockedReason(disable) ?? "They are signed out at once and cannot sign in until enabled."}
          >
            <ConfirmDialog
              triggerLabel="Disable sign-in"
              triggerIcon={<Ban {...ICON_PROPS} className="size-4" />}
              isTriggerDisabled={blockedReason(disable) !== null}
              triggerDescribedBy={hintId("disable")}
              title={`Disable sign-in for ${name}?`}
              description="They are signed out at once and cannot sign in or reset their password until enabled. Their orders and data stay."
              confirmLabel="Disable sign-in"
              confirmVariant="danger"
              withPassword={needsStepUp(disable)}
              action={disableUserAction.bind(null, userId)}
              focusAfterId={focusId}
            />
          </ActionRow>
        ) : null}
        {show("enable") ? (
          <ActionRow hintId={hintId("enable")} hint={blockedReason(enable) ?? "They can sign in again with their current password."}>
            <ConfirmDialog
              triggerLabel="Enable sign-in"
              triggerIcon={<RotateCcw {...ICON_PROPS} className="size-4" />}
              isTriggerDisabled={blockedReason(enable) !== null}
              triggerDescribedBy={hintId("enable")}
              title={`Enable sign-in for ${name}?`}
              description="They can sign in again with their current password."
              confirmLabel="Enable sign-in"
              withPassword={needsStepUp(enable)}
              action={enableUserAction.bind(null, userId)}
              focusAfterId={focusId}
            />
          </ActionRow>
        ) : null}
        {show("reset_password") ? (
          <ActionRow
            hintId={hintId("reset_password")}
            hint={blockedReason(reset) ?? "Set a password to hand over. They must choose their own at the next sign-in."}
          >
            <Button
              variant="secondary"
              size="sm"
              isMagnetic={false}
              iconStart={<KeyRound {...ICON_PROPS} className="size-4" />}
              aria-haspopup="dialog"
              aria-describedby={hintId("reset_password")}
              disabled={blockedReason(reset) !== null}
              onClick={() => {
                setResetDialogKey((key) => key + 1);
                setIsResetOpen(true);
              }}
            >
              Reset password
            </Button>
          </ActionRow>
        ) : null}
        {show("sign_out") ? (
          <ActionRow hintId={hintId("sign_out")} hint={blockedReason(signOut) ?? "Every session ends now."}>
            <ConfirmDialog
              triggerLabel="Sign out everywhere"
              triggerIcon={<LogOut {...ICON_PROPS} className="size-4" />}
              isTriggerDisabled={blockedReason(signOut) !== null}
              triggerDescribedBy={hintId("sign_out")}
              title={`Sign ${name} out everywhere?`}
              description="Every session ends now. They can sign in again with their password."
              confirmLabel="Sign out everywhere"
              action={signOutUserEverywhereAction.bind(null, userId)}
              focusAfterId={focusId}
            />
          </ActionRow>
        ) : null}
        {show("delete") ? (
          <ActionRow
            hintId={hintId("delete")}
            hint={blockedReason(remove) ?? "Removes the account for good. Orders and reviews stay, unlinked."}
          >
            <ConfirmDialog
              triggerLabel="Delete account"
              triggerIcon={<Trash2 {...ICON_PROPS} className="size-4" />}
              isTriggerDisabled={blockedReason(remove) !== null}
              triggerDescribedBy={hintId("delete")}
              title={`Delete ${name}'s account?`}
              description="This cannot be undone."
              confirmLabel="Delete account"
              confirmVariant="danger"
              confirmText={email}
              withPassword={needsStepUp(remove)}
              action={deleteUserAction.bind(null, userId)}
              redirectTo={routes.adminUsers()}
            >
              <DeleteSummary orderCount={props.orderCount} reviewCount={props.reviewCount} keptLinks={props.keptLinks} />
            </ConfirmDialog>
          </ActionRow>
        ) : null}
      </ul>
      {roleChoices ? (
        <ChangeRoleDialog
          key={`role-${roleDialogKey}`}
          open={isRoleOpen}
          onOpenChange={setIsRoleOpen}
          userId={userId}
          name={name}
          firstName={firstName}
          currentRoleId={currentRoleId}
          choices={roleChoices}
          onChanged={(message) => {
            setIsRoleOpen(false);
            toast({ tone: "success", title: message });
            refocus();
          }}
        />
      ) : null}
      <ResetPasswordDialog
        key={`reset-${resetDialogKey}`}
        open={isResetOpen}
        onOpenChange={setIsResetOpen}
        userId={userId}
        name={name}
        onReset={({ message, password }) => {
          setIsResetOpen(false);
          if (password) setSecret(password);
          else {
            toast({ tone: "success", title: message });
            refocus();
          }
        }}
      />
      <OneTimeSecretDialog
        secret={secret}
        holderName={name}
        title="The password is reset"
        onDone={() => {
          setSecret(null);
          toast({ tone: "success", title: `${name}'s password is reset.` });
          refocus();
        }}
      />
    </>
  );
}
