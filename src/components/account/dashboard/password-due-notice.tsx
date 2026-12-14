"use client";

import { useEffect, useRef } from "react";

import { FormNotice } from "@/components/account/form-notice";

export const PASSWORD_DUE_MESSAGE = "Choose a new password. Someone else set your current one.";

export interface PasswordDueNoticeProps {
  /** The page was opened with `?password=required` (where the admin sends staff): focus starts here. */
  shouldFocus: boolean;
  className?: string;
}

/**
 * Asks for a new password while the current one was set by staff (at creation or an admin reset),
 * above the form that changes it. Staff find the admin closed until then; customers only see this.
 * Focus moves here once per mount: a page kept in a hidden Activity re-runs its effects when it is
 * shown again, and focus must not jump back to the notice then.
 */
export function PasswordDueNotice({ shouldFocus, className }: PasswordDueNoticeProps) {
  const noticeRef = useRef<HTMLDivElement>(null);
  const hasFocusedRef = useRef(false);

  useEffect(() => {
    if (!shouldFocus || hasFocusedRef.current) return;
    hasFocusedRef.current = true;
    noticeRef.current?.focus();
  }, [shouldFocus]);

  return (
    <FormNotice ref={noticeRef} tone="warning" className={className}>
      {PASSWORD_DUE_MESSAGE}
    </FormNotice>
  );
}
