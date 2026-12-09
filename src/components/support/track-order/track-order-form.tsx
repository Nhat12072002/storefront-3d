"use client";

import { ArrowRight } from "lucide-react";
import { useEffect, useRef } from "react";

import { FormNotice } from "@/components/account/form-notice";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { EXAMPLE_ORDER_NUMBER } from "@/content/support";

import { useTrackOrder, type TrackOrderState } from "./track-order-context";

export interface TrackOrderFormProps {
  /** A well-formed order number from the link that opened the page (`?order=`). */
  defaultOrderNumber?: string;
}

/**
 * The lookup: the order number and the email address it was placed with. A refused attempt keeps
 * what was typed, puts each problem under its field and moves focus to the first one; a message the
 * fields cannot carry (nothing found, too many attempts) sits above the button.
 */
export function TrackOrderForm({ defaultOrderNumber = "" }: TrackOrderFormProps) {
  const { state, formAction, isPending, handleSubmit } = useTrackOrder();
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  // Effects run again when a page left in the background is shown again: answer each attempt once.
  const answeredRef = useRef<TrackOrderState | null>(null);
  const values = state.values ?? {};
  const fieldError = (name: string) => (state.status === "error" ? state.fieldErrors?.[name]?.[0] : undefined);

  useEffect(() => {
    if (state.status !== "error" || answeredRef.current === state) return;
    answeredRef.current = state;
    const invalidField = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (invalidField ?? noticeRef.current)?.focus();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <Field label="Order number" error={fieldError("orderNumber")} isRequired>
        <Input
          name="orderNumber"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={EXAMPLE_ORDER_NUMBER}
          defaultValue={values.orderNumber ?? defaultOrderNumber}
          className="type-figure uppercase placeholder:normal-case"
        />
      </Field>
      <Field label="Email" error={fieldError("email")} isRequired>
        <Input
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={values.email ?? ""}
        />
      </Field>
      <div className="flex flex-col gap-6 pt-2">
        {state.status === "error" ? (
          <FormNotice ref={noticeRef} tone="error">
            {state.message}
          </FormNotice>
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          isLoading={isPending}
          iconEnd={isPending ? undefined : <ArrowRight {...ICON_PROPS} className="size-4" />}
        >
          {isPending ? "Looking for the order" : "Find the order"}
        </Button>
      </div>
    </form>
  );
}
