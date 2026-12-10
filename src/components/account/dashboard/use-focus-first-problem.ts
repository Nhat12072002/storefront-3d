"use client";

import { useEffect, useRef, type RefObject } from "react";

import type { FormState } from "@/types/action";

/**
 * After each answer of the server, moves focus to the first field marked invalid, else to the form's
 * notice, so keyboard and screen-reader users land on what needs fixing or on what happened. Once per
 * answer: a page kept in a hidden Activity re-runs its effects when it is shown again.
 */
export function useFocusFirstProblem<TData>(
  formRef: RefObject<HTMLFormElement | null>,
  state: FormState<TData>,
  noticeRef?: RefObject<HTMLElement | null>,
): void {
  const answeredRef = useRef<FormState<TData> | null>(null);
  useEffect(() => {
    if (state.status === "idle" || answeredRef.current === state) return;
    answeredRef.current = state;
    const invalidField =
      state.status === "error" ? formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
    (invalidField ?? noticeRef?.current)?.focus();
  }, [formRef, noticeRef, state]);
}
