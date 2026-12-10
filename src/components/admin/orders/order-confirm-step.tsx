"use client";

import { useEffect, useRef, useState } from "react";

import { changeOrderAction } from "@/actions/admin/orders";
import { ConfirmDialog } from "@/components/admin/kit";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { OrderStatuses } from "@/lib/validation/admin/orders";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { fail, type ActionResult } from "@/types/action";

import type { ConfirmOrderStep } from "./order-steps";

export interface OrderConfirmStepProps {
  orderId: string;
  /**
   * The statuses the step was worded for, sent with it. The sheet remounts this step when they
   * change, so the dialog never confirms wording, or a tick, given for another state.
   */
  expected: OrderStatuses;
  step: ConfirmOrderStep;
  /** Called as the step is sent, so the sheet can keep the focus once the step's button is gone. */
  onStarted: () => void;
  /**
   * A refusal that is not about the reason (the order moved on meanwhile). The sheet re-renders and
   * may take this step away, dialog and all, so it repeats the message where it stays in view.
   */
  onRefused: (message: string) => void;
}

/**
 * A step that asks first (cancel, refund, a payment or a return recorded by hand): a confirmation
 * that says what happens to the stock, the coupon and the money, with the reason the step writes
 * to the timeline. A required reason is checked here before anything is sent, and again on the
 * server; its message sits under the field, which takes the focus.
 */
export function OrderConfirmStep({ orderId, expected, step, onStarted, onRefused }: OrderConfirmStepProps) {
  const { intent, label, confirm } = step;
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const [isSettledExternally, setIsSettledExternally] = useState(false);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  // ConfirmDialog keeps its content mounted while closed, so the field's message is put away when
  // the dialog closes: the next opening starts without a stale complaint. The reason typed stays.
  useEffect(() => {
    const dialog = fieldsRef.current?.closest("dialog");
    if (!dialog) return;
    const clearError = () => setReasonError(undefined);
    dialog.addEventListener("close", clearError);
    return () => dialog.removeEventListener("close", clearError);
  }, []);

  const showReasonError = (message: string) => {
    setReasonError(message);
    reasonRef.current?.focus();
  };

  const take = async (): Promise<ActionResult> => {
    if (confirm.reason.requiredMessage && reason.trim() === "") {
      showReasonError(confirm.reason.requiredMessage);
      return fail("VALIDATION", CHECK_FIELDS_MESSAGE);
    }
    onStarted();
    const settledAs = isSettledExternally && confirm.settlement ? confirm.settlement.settledAs : null;
    const result = await changeOrderAction({ orderId, intent, expected, reason, settledAs });
    if (result.ok) {
      setReasonError(undefined);
      return result;
    }
    const fieldMessage = result.error.fieldErrors?.reason?.[0];
    if (fieldMessage) showReasonError(fieldMessage);
    else onRefused(result.error.message);
    return result;
  };

  return (
    <ConfirmDialog
      triggerLabel={label}
      title={confirm.title}
      description={confirm.description}
      confirmLabel={confirm.confirmLabel}
      cancelLabel={confirm.cancelLabel}
      action={take}
    >
      <div ref={fieldsRef} className="flex flex-col gap-4">
        <Field
          label={confirm.reason.label}
          hint={confirm.reason.hint}
          error={reasonError}
          isRequired={confirm.reason.requiredMessage !== null}
          isOptional={confirm.reason.requiredMessage === null}
        >
          <Textarea
            ref={reasonRef}
            name="reason"
            rows={3}
            value={reason}
            maxLength={confirm.reason.maxLength}
            onChange={(event) => {
              setReason(event.target.value);
              if (reasonError && event.target.value.trim() !== "") setReasonError(undefined);
            }}
            className="min-h-24"
          />
        </Field>
        {confirm.settlement ? (
          <Checkbox
            name="isPaymentSettledExternally"
            label={confirm.settlement.label}
            description={confirm.settlement.description}
            checked={isSettledExternally}
            onChange={(event) => setIsSettledExternally(event.target.checked)}
          />
        ) : null}
      </div>
    </ConfirmDialog>
  );
}
