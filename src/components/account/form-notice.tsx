"use client";

import { AlertCircle, Check, TriangleAlert } from "lucide-react";
import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
  type RefCallback,
  type RefObject,
} from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

export type FormNoticeTone = "error" | "success" | "warning";

export interface FormNoticeProps {
  /**
   * error: what stopped the form (read out at once); success: what the form did (read out politely);
   * warning: what the form is there for right now, shown before any attempt ("Choose a new password").
   */
  tone: FormNoticeTone;
  children: ReactNode;
  /** Lets the form move focus here after an attempt, so the message is the next thing read. */
  ref?: Ref<HTMLDivElement>;
  className?: string;
}

const TONES = {
  error: { Icon: AlertCircle, rule: "border-error", icon: "text-error" },
  success: { Icon: Check, rule: "border-accent-line", icon: "text-accent" },
  warning: { Icon: TriangleAlert, rule: "border-warning", icon: "text-warning" },
} as const satisfies Record<FormNoticeTone, { Icon: typeof Check; rule: string; icon: string }>;

/**
 * The one message a form has about itself: a rule on the left, an icon, the text. Answers sit above
 * the submit button; a warning sits above the form it explains.
 */
export function FormNotice({ tone, children, ref, className }: FormNoticeProps) {
  const { Icon, rule, icon } = TONES[tone];
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 border-l-2 py-1 pl-4 text-small text-fg focus-visible:outline-offset-4",
        rule,
        className,
      )}
    >
      <Icon {...ICON_PROPS} className={cn("mt-0.5 size-4 shrink-0", icon)} />
      <div className="min-w-0 wrap-anywhere">{children}</div>
    </div>
  );
}

/**
 * What a form's FormNotice says about an answer: the server's message, or the shared summary when the
 * fields carry their own messages. A refusal aimed at one field (an email that already has an account,
 * a wrong current password) comes back as both the message and that field's error, so the notice gives
 * the summary instead of saying it twice.
 */
export function formNoticeMessage<TData>(state: FormState<TData>): string | undefined {
  const hasFieldErrors = state.status === "error" && Object.keys(state.fieldErrors ?? {}).length > 0;
  return hasFieldErrors ? CHECK_FIELDS_MESSAGE : state.message;
}

/** A Server Action written for `useActionState` (src/actions): previous state and the posted form in. */
export type FormStateAction = (previous: FormState, formData: FormData) => Promise<FormState>;

export interface ActionForm {
  /**
   * The server's last answer: idle before the first attempt, and again once the answer is stale (the
   * page was left and shown again) or dismissed.
   */
  state: FormState;
  /** What the server echoed back (never a password): the fields' defaults, kept after the message goes. */
  values: Readonly<Record<string, string>>;
  /** For `<form action>`, so the form posts before hydration too. */
  formAction: (formData: FormData) => void;
  isPending: boolean;
  /** For `<form ref>`. */
  formRef: RefCallback<HTMLFormElement>;
  /** For the FormNotice: focus lands on it when no field is to blame. */
  noticeRef: RefObject<HTMLDivElement | null>;
  /** For `<form onSubmit>` once hydrated. */
  handleSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** The first message the server put under a field, if any. */
  fieldError: (name: string) => string | undefined;
  /** What the FormNotice says (see formNoticeMessage). */
  noticeMessage: string | undefined;
  /** Put the current answer away (a confirmation the visitor is done with). */
  dismiss: () => void;
}

/**
 * Wiring for a form posted to a Server Action through `useActionState`.
 *
 * - The form keeps `action={formAction}` so it posts before hydration; once hydrated, `handleSubmit`
 *   sends the same data in a transition instead, so React does not reset the fields after a refused
 *   attempt and what was typed stays (the server never echoes a password).
 * - After each answer, focus moves to the first invalid field, else to the FormNotice. Only once per
 *   answer: Activity re-runs effects when a page that was left is shown again.
 * - Pages stay mounted in a hidden Activity after navigating away. When that happens after an attempt,
 *   the answer is put away and the fields return to their defaults, so coming back shows neither a stale
 *   message nor a typed password (signing in navigates away and leaves the form behind).
 */
export function useActionForm(action: FormStateAction): ActionForm {
  const [actionState, formAction, isPending] = useActionState<FormState, FormData>(action, IDLE_FORM_STATE);
  const [settledState, setSettledState] = useState<FormState | null>(null);
  const formElementRef = useRef<HTMLFormElement | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const latestStateRef = useRef<FormState>(IDLE_FORM_STATE);
  const answeredStateRef = useRef<FormState | null>(null);
  const hasSubmittedRef = useRef(false);
  const state = actionState === settledState ? IDLE_FORM_STATE : actionState;

  useEffect(() => {
    latestStateRef.current = actionState;
  }, [actionState]);

  // Hiding the page cleans up layout effects: the answer on screen becomes stale.
  useLayoutEffect(() => () => setSettledState(latestStateRef.current), []);

  // Hiding the page also detaches refs (the pattern of node_modules/next/dist/docs/app/guides/preserving-ui-state.md).
  const formRef = useCallback((form: HTMLFormElement | null) => {
    formElementRef.current = form;
    if (!form) return;
    return () => {
      formElementRef.current = null;
      if (!hasSubmittedRef.current) return;
      hasSubmittedRef.current = false;
      form.reset();
    };
  }, []);

  useEffect(() => {
    if (state.status === "idle" || answeredStateRef.current === state) return;
    answeredStateRef.current = state;
    const invalidField =
      state.status === "error" ? formElementRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
    (invalidField ?? noticeRef.current)?.focus();
  }, [state]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    hasSubmittedRef.current = true;
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return {
    state,
    values: actionState.values ?? {},
    formAction,
    isPending,
    formRef,
    noticeRef,
    handleSubmit,
    fieldError: (name) => (state.status === "error" ? state.fieldErrors?.[name]?.[0] : undefined),
    noticeMessage: formNoticeMessage(state),
    dismiss: () => setSettledState(actionState),
  };
}
