"use client";

import { useId, useRef, useState } from "react";

import { shipOrderAction } from "@/actions/admin/orders";
import { FormNotice, useActionForm } from "@/components/account/form-notice";
import { useCloseDialogsOnHide } from "@/components/account/dashboard/use-close-dialogs-on-hide";
import { Button } from "@/components/ui/button";
import { buttonStyles } from "@/components/ui/button-styles";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast-store";
import type { OrderStatuses } from "@/lib/validation/admin/orders";
import type { FormState } from "@/types/action";

const SHIPPED_FALLBACK_MESSAGE = "The order is with the carrier.";

export interface ShipFieldLimits {
  carrier: number;
  trackingNumber: number;
}

interface ShipOrderFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  orderNumber: string;
  expected: OrderStatuses;
  carriers: readonly string[];
  limits: ShipFieldLimits;
  onStarted: () => void;
  onRefused: (message: string) => void;
  onShipped: (message: string) => void;
}

/** The dialog's form. Remounted for every opening, so each one starts empty. */
function ShipOrderForm(props: ShipOrderFormProps) {
  const { open, onOpenChange, orderId, orderNumber, expected, carriers, limits, onStarted, onRefused, onShipped } = props;
  const formId = useId();
  const carriersLabelId = useId();
  const carrierRef = useRef<HTMLInputElement>(null);
  const trackingRef = useRef<HTMLInputElement>(null);
  const ship = async (previous: FormState, formData: FormData): Promise<FormState> => {
    onStarted();
    const next = await shipOrderAction(previous, formData);
    if (next.status === "success") onShipped(next.message ?? SHIPPED_FALLBACK_MESSAGE);
    else if (next.message && !next.fieldErrors) onRefused(next.message);
    return next;
  };
  const { state, values, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } =
    useActionForm(ship);

  // A carrier used before fills the field in one press; the tracking number is what comes next.
  const pickCarrier = (carrier: string) => {
    if (carrierRef.current) carrierRef.current.value = carrier;
    trackingRef.current?.focus();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      title={
        <>
          Ship <span className="whitespace-nowrap">{orderNumber}</span>
        </>
      }
      description="Record the parcel as handed to the carrier. The customer sees the tracking number on their order and tracking pages."
      size="sm"
      initialFocusRef={carrierRef}
      footer={
        <>
          <Button variant="secondary" size="sm" isMagnetic={false} disabled={isPending} onClick={() => onOpenChange(false)}>
            Not yet
          </Button>
          <Button type="submit" form={formId} size="sm" isMagnetic={false} isLoading={isPending}>
            Mark as shipped
          </Button>
        </>
      }
    >
      <form
        id={formId}
        ref={formRef}
        action={formAction}
        onSubmit={handleSubmit}
        noValidate
        className="flex flex-col gap-6"
      >
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="expectedStatus" value={expected.status} />
        <input type="hidden" name="expectedPaymentStatus" value={expected.paymentStatus} />
        <input type="hidden" name="expectedFulfillmentStatus" value={expected.fulfillmentStatus} />
        <Field label="Carrier" error={fieldError("carrier")} isRequired>
          <Input
            ref={carrierRef}
            name="carrier"
            defaultValue={values.carrier ?? ""}
            maxLength={limits.carrier}
            autoComplete="off"
          />
        </Field>
        {carriers.length > 0 ? (
          <div className="-mt-3 flex flex-col gap-2">
            <p id={carriersLabelId} className="type-label text-fg-muted">
              Carriers used before
            </p>
            <div role="group" aria-labelledby={carriersLabelId} className="flex flex-wrap gap-2">
              {carriers.map((carrier) => (
                <button
                  key={carrier}
                  type="button"
                  onClick={() => pickCarrier(carrier)}
                  className={buttonStyles({ variant: "ghost", size: "sm", className: "border border-line" })}
                >
                  {carrier}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <Field label="Tracking number" error={fieldError("trackingNumber")} isOptional>
          <Input
            ref={trackingRef}
            name="trackingNumber"
            defaultValue={values.trackingNumber ?? ""}
            maxLength={limits.trackingNumber}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="type-figure"
          />
        </Field>
        {noticeMessage && state.status === "error" ? (
          <FormNotice ref={noticeRef} tone="error">
            {noticeMessage}
          </FormNotice>
        ) : null}
      </form>
    </Dialog>
  );
}

export interface ShipOrderDialogProps {
  orderId: string;
  orderNumber: string;
  /** The statuses the sheet showed: a parcel shipped meanwhile, from another page, is not shipped twice. */
  expected: OrderStatuses;
  /** The button: "Ship order". */
  label: string;
  /** The order's next step: the button takes the primary style. */
  isPrimary: boolean;
  disabled: boolean;
  /** Carriers used before, most used first: offered as suggestions. */
  carriers: readonly string[];
  limits: ShipFieldLimits;
  /** Called as the form is sent, so the sheet can keep the focus once this button is gone. */
  onStarted: () => void;
  /**
   * A refusal that is not about a field (the order moved on meanwhile). The sheet re-renders and
   * may take this step away, dialog and all, so it repeats the message where it stays in view.
   */
  onRefused: (message: string) => void;
}

/**
 * Ships the order: the carrier that takes the parcel, required, and its tracking number. A refusal
 * stays in the dialog under the field it concerns; success closes it, confirms in a toast, and the
 * sheet re-renders with the parcel on its way.
 */
export function ShipOrderDialog({ label, isPrimary, disabled, ...formProps }: ShipOrderDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [openings, setOpenings] = useState(0);
  const hostRef = useRef<HTMLDivElement>(null);
  useCloseDialogsOnHide(hostRef);

  const open = () => {
    setOpenings((count) => count + 1);
    setIsOpen(true);
  };

  const handleShipped = (message: string) => {
    setIsOpen(false);
    toast({ tone: "success", title: message });
  };

  return (
    <div ref={hostRef} className="contents">
      <Button
        variant={isPrimary ? "primary" : "secondary"}
        size="sm"
        isMagnetic={false}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={open}
      >
        {label}
      </Button>
      <ShipOrderForm key={openings} open={isOpen} onOpenChange={setIsOpen} onShipped={handleShipped} {...formProps} />
    </div>
  );
}
