"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";

import { placeOrderAction } from "@/actions/checkout";
import { cn } from "@/lib/utils";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";
import type { ShippingDestination } from "@/types/cart";
import type { CheckoutContextDTO, PlaceOrderOutcome } from "@/types/order";

import { AddressFields } from "./address-fields";
import { CheckoutStep } from "./checkout-step";
import { ContactAside } from "./contact-aside";
import { ContactFields } from "./contact-fields";
import { DEFAULT_COUNTRY_CODE, fieldError, type AddressDefaults } from "./form-values";
import { PaymentPanel } from "./payment-panel";
import { PlaceOrderBar } from "./place-order-bar";
import { ReviewFields } from "./review-fields";
import { SavedAddresses } from "./saved-addresses";
import { ShippingOptions } from "./shipping-options";
import { isQuotedFor, type CheckoutQuote } from "./use-checkout-quote";
import { useDeliveryAddress } from "./use-delivery-address";

type CheckoutFormState = FormState<PlaceOrderOutcome>;

export interface CheckoutFormProps {
  context: CheckoutContextDTO;
  checkoutQuote: CheckoutQuote;
  className?: string;
}

function destinationOf(defaults: AddressDefaults): ShippingDestination {
  return { country: defaults.country || DEFAULT_COUNTRY_CODE, region: defaults.region || null };
}

/** After a refused attempt, focus the first field with an error, else the message by the button. */
function useFocusFirstProblem(
  formRef: RefObject<HTMLFormElement | null>,
  messageRef: RefObject<HTMLDivElement | null>,
  state: CheckoutFormState,
): void {
  useEffect(() => {
    if (state.status !== "error") return;
    const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (invalid ?? messageRef.current)?.focus();
  }, [state, formRef, messageRef]);
}

/**
 * The checkout form: one calm page in five numbered steps (contact, delivery, shipping, payment,
 * review). It posts to placeOrderAction through useActionState. Submitting goes through onSubmit and a
 * transition rather than the form action, so React does not reset the fields after a refused attempt:
 * what the shopper typed stays, and the errors appear under their fields. Without JavaScript the form
 * still posts to the action, which echoes the values back.
 */
export function CheckoutForm({ context, checkoutQuote, className }: CheckoutFormProps) {
  const [state, formAction, isPending] = useActionState<CheckoutFormState, FormData>(placeOrderAction, IDLE_FORM_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const messageRef = useRef<HTMLDivElement>(null);
  const { quote, selectedMethodCode, isUpdating, notice, requestQuote } = checkoutQuote;
  const delivery = useDeliveryAddress(context, state.values);
  const [destination, setDestination] = useState<ShippingDestination>(() => destinationOf(delivery.defaults));
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  useFocusFirstProblem(formRef, messageRef, state);

  const quoteFor = (next: ShippingDestination) => requestQuote({ destination: next, shippingMethodCode: selectedMethodCode });

  const repriceFor = (next: ShippingDestination) => {
    setDestination(next);
    quoteFor(next);
  };

  // The quote may be for another place than the address the form opens with (an estimate made in the cart).
  // The form already shows that destination, so the mount effect only asks the server; it sets no state.
  const syncQuoteWithForm = useEffectEvent(() => {
    if (!isQuotedFor(quote, destination)) quoteFor(destination);
  });
  useEffect(() => {
    syncQuoteWithForm();
  }, []);

  const handleChoose = (choice: string) => repriceFor(destinationOf(delivery.choose(choice, destination.country)));
  const handleMethodSelect = (code: string) => requestQuote({ destination, shippingMethodCode: code });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending || isUpdating) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className={cn("flex flex-col", className)}>
      <CheckoutStep step="contact" aside={<ContactAside customer={context.customer} />}>
        <ContactFields
          defaultEmail={state.values?.email ?? context.customer?.email ?? ""}
          defaultPhone={state.values?.phone ?? context.customer?.phone ?? ""}
          errors={errors}
        />
      </CheckoutStep>
      <CheckoutStep step="delivery">
        {context.addresses.length > 0 ? (
          <SavedAddresses addresses={context.addresses} value={delivery.choice} onValueChange={handleChoose} />
        ) : null}
        <AddressFields
          key={delivery.fieldsKey}
          group="shippingAddress"
          defaults={delivery.defaults}
          errors={errors}
          onDestinationChange={repriceFor}
        />
      </CheckoutStep>
      <CheckoutStep step="shipping">
        <ShippingOptions
          methods={quote.shippingMethods}
          selectedCode={selectedMethodCode}
          onSelect={handleMethodSelect}
          isUpdating={isUpdating}
          hasDestination={quote.destination !== null}
          error={fieldError(errors, "shippingMethodCode")}
          notice={notice}
        />
      </CheckoutStep>
      <CheckoutStep step="payment">
        <PaymentPanel mode={context.paymentMode} />
      </CheckoutStep>
      <CheckoutStep step="review">
        <div className="flex flex-col gap-10">
          <ReviewFields errors={errors} values={state.values} billingDefaults={{ country: destination.country }} />
          <input type="hidden" name="expectedTotal" value={quote.totals.grandTotal} />
          <PlaceOrderBar
            grandTotal={quote.totals.grandTotal}
            isTaxPending={quote.destination !== null && quote.totals.taxTotal === null}
            isPending={isPending}
            isUpdatingQuote={isUpdating}
            paymentProvider={context.paymentMode.provider}
            message={state.status === "error" ? (state.message ?? null) : null}
            messageRef={messageRef}
          />
        </div>
      </CheckoutStep>
    </form>
  );
}
