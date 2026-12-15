"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";

import { FormNotice } from "@/components/account/form-notice";
import { PasswordInput } from "@/components/account/password-input";
import { Button } from "@/components/ui/button";
import type { ButtonSize, ButtonVariant } from "@/components/ui/button-styles";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast-store";
import { PASSWORD_MAX_LENGTH } from "@/lib/validation/account";
import type { ActionResult } from "@/types/action";

import { focusWhenSettled } from "./focus";

const OFFLINE_MESSAGE = "The change could not be sent. Check your connection and try again.";
const DONE_FALLBACK_MESSAGE = "Done.";
/** The field an action names when the password it was given is wrong (src/server/admin/access/reauth.ts). */
const PASSWORD_FIELD = "currentPassword";

/** What the dialog hands its action: only what it asked for. */
export interface ConfirmDialogInput {
  /** The actor's own password, with `withPassword`. */
  password?: string;
  /** What was typed into the confirmation field, with `confirmText`. */
  confirmation?: string;
}

/** A button variant, or "danger": an outline in the error colour for a change that cannot be undone. */
export type ConfirmVariant = ButtonVariant | "danger";

const DANGER_CLASSES = "border-error text-error hover:border-error hover:bg-error hover:text-ground";

export interface ConfirmDialogProps {
  /** The button that opens the dialog: "Archive product". */
  triggerLabel: string;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  /** A lucide icon with ICON_PROPS, `size-4`. */
  triggerIcon?: ReactNode;
  triggerClassName?: string;
  /** The trigger is shown but cannot be pressed (a rule blocks the change; say why beside it). */
  isTriggerDisabled?: boolean;
  /** Names the trigger's hint (the reason it is disabled) for assistive technology. */
  triggerDescribedBy?: string;
  /** A question naming the record: "Archive Okuri A1?". */
  title: string;
  /** What happens, and what stays as it is: one or two sentences. */
  description: ReactNode;
  /** Verb + object: "Archive product". */
  confirmLabel: string;
  /** "danger" for a change that cannot be undone. Default: primary. */
  confirmVariant?: ConfirmVariant;
  /** The safe way out, focused when the dialog opens: "Keep it". */
  cancelLabel?: string;
  /**
   * A typed confirmation: the confirm button stays disabled until the field holds this text (trimmed,
   * any letter case). For changes that cannot be undone: the account's email before deleting it.
   */
  confirmText?: string;
  /** Ask for the actor's own password ("Your password"): the change needs step-up. */
  withPassword?: boolean;
  /**
   * The change, usually a Server Action bound to the record: `archiveProductAction.bind(null, id)`.
   * It gets what the dialog asked for (the password, the typed confirmation); an action that needs
   * neither may take no argument. Expected refusals come back as `{ ok: false }` and show in the dialog.
   */
  action: (input: ConfirmDialogInput) => Promise<ActionResult<unknown>>;
  /** The toast after success when the action returns no message. */
  successMessage?: string;
  /** Go here after success (the list, once the record is gone). Otherwise the page stays. */
  redirectTo?: string;
  /**
   * After success on a page that stays, focus the element with this id once the page has re-rendered,
   * if the focus was lost on the way (the trigger itself may be gone: "Disable" became "Enable").
   */
  focusAfterId?: string;
  /** More inside the dialog, between the description and the buttons. */
  children?: ReactNode;
}

/** The typed confirmation matches: trimmed, any letter case. */
function matchesConfirmText(typed: string, expected: string): boolean {
  return typed.trim().toLowerCase() === expected.trim().toLowerCase();
}

/**
 * Asks before a destructive or hard-to-undo change. The safe choice holds the focus when it opens;
 * Escape and the backdrop close it unless the change is running; focus returns to the trigger. A
 * refusal stays in the dialog; success closes it, confirms in a toast and, if asked, moves on. It
 * closes when its page is hidden (Next keeps visited pages in a hidden Activity), so a modal left
 * open never makes the next page inert.
 *
 * With `confirmText` and `withPassword` it holds a small form: Enter in either field confirms, and
 * what was typed is cleared whenever the dialog closes, so a password never waits in a closed dialog.
 */
export function ConfirmDialog({
  triggerLabel,
  triggerVariant = "secondary",
  triggerSize = "sm",
  triggerIcon,
  triggerClassName,
  isTriggerDisabled = false,
  triggerDescribedBy,
  title,
  description,
  confirmLabel,
  confirmVariant = "primary",
  cancelLabel = "Keep it",
  confirmText,
  withPassword = false,
  action,
  successMessage,
  redirectTo,
  focusAfterId,
  children,
}: ConfirmDialogProps) {
  const router = useRouter();
  const formId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [isPending, startTransition] = useTransition();
  const hostRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const hasFields = confirmText !== undefined || withPassword;
  const isConfirmed = confirmText === undefined || matchesConfirmText(typed, confirmText);

  useEffect(() => {
    const host = hostRef.current;
    return () => {
      host?.querySelectorAll("dialog").forEach((dialog) => {
        if (dialog.open) dialog.close();
      });
    };
  }, []);

  const reset = () => {
    setError(null);
    setPasswordError(null);
    setTyped("");
    setPassword("");
  };

  const close = () => {
    if (isPending) return;
    reset();
    setIsOpen(false);
  };

  const confirm = () => {
    if (isPending || !isConfirmed) return;
    setError(null);
    setPasswordError(null);
    const input: ConfirmDialogInput = {};
    if (withPassword) input.password = password;
    if (confirmText !== undefined) input.confirmation = typed;
    startTransition(async () => {
      try {
        const result = await action(input);
        if (!result.ok) {
          const fieldError = result.error.fieldErrors?.[PASSWORD_FIELD]?.[0] ?? null;
          setError(result.error.message);
          if (withPassword && fieldError) {
            setPasswordError(fieldError);
            setPassword("");
            passwordRef.current?.focus();
          }
          return;
        }
        reset();
        setIsOpen(false);
        toast({ tone: "success", title: result.message ?? successMessage ?? DONE_FALLBACK_MESSAGE });
        if (redirectTo) router.push(redirectTo);
        else if (focusAfterId) focusWhenSettled(() => document.getElementById(focusAfterId), { onlyIfLost: true });
      } catch {
        setError(OFFLINE_MESSAGE);
      }
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    confirm();
  };

  return (
    <div ref={hostRef} className="contents">
      <Button
        variant={triggerVariant}
        size={triggerSize}
        iconStart={triggerIcon}
        isMagnetic={false}
        aria-haspopup="dialog"
        disabled={isTriggerDisabled}
        aria-describedby={triggerDescribedBy}
        onClick={() => setIsOpen(true)}
        className={triggerClassName}
      >
        {triggerLabel}
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={(next) => (next ? setIsOpen(true) : close())}
        title={title}
        description={description}
        size="sm"
        initialFocusRef={cancelRef}
        footer={
          <>
            <Button ref={cancelRef} variant="secondary" size="sm" isMagnetic={false} disabled={isPending} onClick={close}>
              {cancelLabel}
            </Button>
            <Button
              type={hasFields ? "submit" : "button"}
              form={hasFields ? formId : undefined}
              variant={confirmVariant === "danger" ? "secondary" : confirmVariant}
              className={confirmVariant === "danger" ? DANGER_CLASSES : undefined}
              size="sm"
              isMagnetic={false}
              isLoading={isPending}
              disabled={!isConfirmed}
              onClick={hasFields ? undefined : confirm}
            >
              {confirmLabel}
            </Button>
          </>
        }
      >
        {children || error || hasFields ? (
          <div className="flex flex-col gap-4">
            {children}
            {hasFields ? (
              <form id={formId} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
                {confirmText !== undefined ? (
                  <Field label={<>Type <span className="wrap-anywhere">{confirmText}</span> to confirm</>}>
                    <Input
                      value={typed}
                      onChange={(event) => setTyped(event.target.value)}
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      disabled={isPending}
                    />
                  </Field>
                ) : null}
                {withPassword ? (
                  <Field label="Your password" hint="This change needs your own password." error={passwordError}>
                    <PasswordInput
                      ref={passwordRef}
                      name={PASSWORD_FIELD}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete="current-password"
                      maxLength={PASSWORD_MAX_LENGTH}
                      disabled={isPending}
                    />
                  </Field>
                ) : null}
              </form>
            ) : null}
            {error ? <FormNotice tone="error">{error}</FormNotice> : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
