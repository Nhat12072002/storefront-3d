"use client";

import { ArrowRight } from "lucide-react";
import { useActionState, useId } from "react";

import { subscribeToNewsletterAction } from "@/actions/newsletter";
import { ICON_PROPS } from "@/components/ui/icon";
import { Spinner } from "@/components/ui/spinner";
import { HONEYPOT_FIELD, type EngagementFormState, type NewsletterSource } from "@/lib/validation/engagement";

const INITIAL_STATE: EngagementFormState = { status: "idle" };

interface NewsletterFormProps {
  source: NewsletterSource;
}

/**
 * The newsletter sign-up: one email field on a hairline, the arrow submits. The confirmation comes
 * from the server; a failed submit keeps what was typed and says what to fix under the field.
 */
export function NewsletterForm({ source }: NewsletterFormProps) {
  const [state, formAction, isPending] = useActionState(subscribeToNewsletterAction, INITIAL_STATE);
  const id = useId();
  const messageId = `${id}-message`;
  const fieldError = state.fieldErrors?.email?.[0];
  const isError = state.status === "error";

  if (state.status === "success") {
    return (
      <p role="status" className="border-b border-line-strong pb-4 text-lead">
        {state.message}
      </p>
    );
  }

  return (
    <form action={formAction} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="source" value={source} />
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label>
          Leave this field empty
          <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label htmlFor={`${id}-email`} className="type-label text-fg-muted">
        Email address
      </label>
      <div className="flex items-center gap-3 border-b border-line-strong transition-colors focus-within:border-fg">
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={state.values?.email ?? ""}
          aria-invalid={isError ? true : undefined}
          aria-describedby={isError ? messageId : undefined}
          placeholder="you@example.com"
          className="min-h-13 min-w-0 flex-1 bg-transparent text-lead outline-none placeholder:text-fg-muted/60"
        />
        <button
          type="submit"
          disabled={isPending}
          aria-label="Subscribe"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-fill text-on-accent transition-colors hover:bg-accent-fill-hover disabled:opacity-60"
        >
          {isPending ? <Spinner /> : <ArrowRight {...ICON_PROPS} className="size-5" />}
        </button>
      </div>
      {isError ? (
        <p id={messageId} role="alert" className="text-caption text-error">
          {fieldError ?? state.message}
        </p>
      ) : (
        <p className="text-caption text-fg-muted">One letter a month. Unsubscribe with one click.</p>
      )}
    </form>
  );
}
