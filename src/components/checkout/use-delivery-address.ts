"use client";

import { useState } from "react";

import type { CheckoutContextDTO } from "@/types/order";

import {
  DEFAULT_COUNTRY_CODE,
  addressDefaultsFrom,
  addressDefaultsFromValues,
  type AddressDefaults,
} from "./form-values";
import { NEW_ADDRESS_CHOICE } from "./saved-addresses";

/** What the delivery fields start from before the shopper picks or types anything. */
function initialDefaults(context: CheckoutContextDTO): AddressDefaults {
  const saved = context.addresses[0];
  if (saved) return addressDefaultsFrom(saved);
  return newAddressDefaults(context, context.quote.destination?.country ?? DEFAULT_COUNTRY_CODE);
}

/** An empty address with the customer's name and the country the order is priced for. */
function newAddressDefaults(context: CheckoutContextDTO, country: string): AddressDefaults {
  const destination = context.quote.destination;
  const isSameCountry = destination?.country === country;
  return {
    firstName: context.customer?.firstName ?? "",
    lastName: context.customer?.lastName ?? "",
    country,
    region: isSameCountry ? (destination?.region ?? "") : "",
    postalCode: isSameCountry ? (destination?.postalCode ?? "") : "",
  };
}

export interface DeliveryAddress {
  /** Saved address id or NEW_ADDRESS_CHOICE. */
  choice: string;
  defaults: AddressDefaults;
  /** Remount key of the address fields: changes when a saved address is loaded into them. */
  fieldsKey: number;
  choose: (choice: string, currentCountry: string) => AddressDefaults;
}

/**
 * Which address the delivery fields show: the signed-in customer's default address, an address they
 * pick from their book, or an empty one. After a refused submission without JavaScript the echoed
 * values win, so the form comes back as it was sent.
 */
export function useDeliveryAddress(context: CheckoutContextDTO, values: Record<string, string> | undefined): DeliveryAddress {
  const [choice, setChoice] = useState(context.addresses[0]?.id ?? NEW_ADDRESS_CHOICE);
  const [picked, setPicked] = useState<AddressDefaults | null>(null);
  const [fieldsKey, setFieldsKey] = useState(0);
  const echoed = addressDefaultsFromValues(values, "shippingAddress");
  const defaults = picked ?? echoed ?? initialDefaults(context);

  const choose = (next: string, currentCountry: string): AddressDefaults => {
    const saved = context.addresses.find((address) => address.id === next);
    const nextDefaults = saved ? addressDefaultsFrom(saved) : newAddressDefaults(context, currentCountry);
    setChoice(next);
    setPicked(nextDefaults);
    setFieldsKey((key) => key + 1);
    return nextDefaults;
  };

  return { choice, defaults, fieldsKey, choose };
}
