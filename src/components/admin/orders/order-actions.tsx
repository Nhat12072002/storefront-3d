"use client";

import { Lock } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";

import { changeOrderAction } from "@/actions/admin/orders";
import { FormNotice } from "@/components/account/form-notice";
import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast-store";
import type { OrderStatuses } from "@/lib/validation/admin/orders";

import { OrderConfirmStep } from "./order-confirm-step";
import type { ConfirmOrderStep, DirectOrderIntent, DirectOrderStep, OrderStep, ShipOrderStep } from "./order-steps";
import { ShipOrderDialog, type ShipFieldLimits } from "./ship-order-dialog";

const OFFLINE_MESSAGE = "The change could not be sent. Check your connection and try again.";
const DONE_FALLBACK_MESSAGE = "The order is updated.";

function isConfirmStep(step: OrderStep): step is ConfirmOrderStep {
  return step.kind === "confirm";
}

function isForwardStep(step: OrderStep): step is DirectOrderStep | ShipOrderStep {
  return step.kind !== "confirm";
}

export interface OrderActionsProps {
  orderId: string;
  orderNumber: string;
  /** The statuses the steps were offered for: every step sends them, and the server refuses it once they differ. */
  expected: OrderStatuses;
  /** Where the order stands, in one sentence. */
  standing: string;
  /** What the customer wrote at checkout, for whoever packs the parcel. */
  customerNote: string | null;
  /** The steps the order can take now that the role may take, worded for it (orderSteps). */
  steps: readonly OrderStep[];
  /**
   * One line, worded on the server, for the steps the order could take that the role may not: "Your
   * role, Support, can't move orders through fulfilment, so those steps are not shown." Null when none.
   */
  withheldStepsNote: string | null;
  /** Carriers used before, offered while shipping. */
  carriers: readonly string[];
  shipLimits: ShipFieldLimits;
}

/**
 * The working part of an order sheet: where the order stands, and only the steps the order can take
 * from there and the role may take. The parcel's next step leads in the primary style; the steps that
 * ask first (cancel, refund, a payment or a return recorded by hand) sit apart. Steps the role may not
 * take are left out and one line says so, so a missing button reads as a decision, not a fault. A
 * step re-renders the sheet on the server; when that takes away the button that held the focus, the
 * focus moves to the new standing (or to the refusal), never to the top of the page. Refusals stay
 * here, in the panel.
 */
export function OrderActions({
  orderId,
  orderNumber,
  expected,
  standing,
  customerNote,
  steps,
  withheldStepsNote,
  carriers,
  shipLimits,
}: OrderActionsProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const [runningIntent, setRunningIntent] = useState<DirectOrderIntent | null>(null);
  const [isPending, startTransition] = useTransition();
  const standingRef = useRef<HTMLParagraphElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const hasStepStartedRef = useRef(false);
  const stateKey = `${expected.status} ${expected.paymentStatus} ${expected.fulfillmentStatus}`;
  const sheetKey = `${stateKey}: ${steps.map((step) => step.intent).join(" ")}`;

  useEffect(() => {
    if (!hasStepStartedRef.current) return;
    hasStepStartedRef.current = false;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    (noticeRef.current ?? standingRef.current)?.focus();
  }, [sheetKey]);

  const handleStarted = () => {
    hasStepStartedRef.current = true;
    setNotice(null);
  };

  const takeDirect = (intent: DirectOrderIntent) => {
    if (isPending) return;
    handleStarted();
    setRunningIntent(intent);
    startTransition(async () => {
      try {
        const result = await changeOrderAction({ orderId, intent, expected });
        if (!result.ok) {
          setNotice(result.error.message);
          return;
        }
        toast({ tone: "success", title: result.message ?? DONE_FALLBACK_MESSAGE });
      } catch {
        setNotice(OFFLINE_MESSAGE);
      }
    });
  };

  const forward = steps.filter(isForwardStep);
  const asking = steps.filter(isConfirmStep);

  return (
    <div className="flex flex-col gap-6">
      <p
        ref={standingRef}
        tabIndex={-1}
        className="max-w-[44ch] text-lead text-fg focus-visible:outline-offset-4"
      >
        {standing}
      </p>
      {customerNote ? (
        <figure className="flex max-w-[64ch] flex-col gap-2 border-l-2 border-line-strong pl-4">
          <figcaption className="type-label text-fg-muted">Note from the customer</figcaption>
          <blockquote className="text-body whitespace-pre-line wrap-break-word text-fg">{customerNote}</blockquote>
        </figure>
      ) : null}
      {steps.length > 0 ? (
        <div className="flex flex-col gap-4 border-t border-line pt-5 md:flex-row md:flex-wrap md:items-start md:justify-between">
          {forward.length > 0 ? (
            <div role="group" aria-label={`Move ${orderNumber} forward`} className="flex flex-wrap gap-3">
              {forward.map((step, index) =>
                step.kind === "ship" ? (
                  <ShipOrderDialog
                    key={step.intent}
                    orderId={orderId}
                    orderNumber={orderNumber}
                    expected={expected}
                    label={step.label}
                    isPrimary={index === 0}
                    disabled={isPending}
                    carriers={carriers}
                    limits={shipLimits}
                    onStarted={handleStarted}
                    onRefused={setNotice}
                  />
                ) : (
                  <Button
                    key={step.intent}
                    variant={index === 0 ? "primary" : "secondary"}
                    size="sm"
                    isMagnetic={false}
                    isLoading={isPending && runningIntent === step.intent}
                    disabled={isPending && runningIntent !== step.intent}
                    onClick={() => takeDirect(step.intent)}
                  >
                    {step.label}
                  </Button>
                ),
              )}
            </div>
          ) : null}
          {asking.length > 0 ? (
            <div role="group" aria-label="Other steps" className="flex flex-wrap gap-3 md:ml-auto">
              {asking.map((step) => (
                // Keyed by the statuses too: once the order moves on, an open dialog closes instead of
                // keeping the old wording and the old tick ("already voided") for the new state.
                <OrderConfirmStep
                  key={`${step.intent} ${stateKey}`}
                  orderId={orderId}
                  expected={expected}
                  step={step}
                  onStarted={handleStarted}
                  onRefused={setNotice}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {withheldStepsNote ? (
        <p role="note" className="flex max-w-[64ch] items-start gap-3 text-small text-fg-muted">
          <Lock {...ICON_PROPS} className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0">{withheldStepsNote}</span>
        </p>
      ) : null}
      {notice ? (
        <FormNotice ref={noticeRef} tone="error">
          {notice}
        </FormNotice>
      ) : null}
    </div>
  );
}
