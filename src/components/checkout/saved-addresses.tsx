"use client";

import { RadioCard, RadioGroup } from "@/components/ui/radio";
import type { AddressDTO } from "@/types/account";

import { formatAddressLine } from "./form-values";

/** Value of the "type a new address" choice; saved addresses use their id. */
export const NEW_ADDRESS_CHOICE = "new";

export interface SavedAddressesProps {
  addresses: readonly AddressDTO[];
  /** An address id or NEW_ADDRESS_CHOICE. */
  value: string;
  onValueChange: (value: string) => void;
}

/**
 * The signed-in customer's address book as radio cards above the address fields: choosing one fills
 * the fields with it, "New address" empties them. The radios are not order fields (the action reads
 * the address fields), so their name is outside the checkout schema.
 */
export function SavedAddresses({ addresses, value, onValueChange }: SavedAddressesProps) {
  return (
    <RadioGroup legend="Saved addresses" className="mb-8">
      <div className="grid gap-3 sm:grid-cols-2">
        {addresses.map((address) => (
          <RadioCard
            key={address.id}
            name="savedAddressChoice"
            value={address.id}
            checked={value === address.id}
            onChange={() => onValueChange(address.id)}
            title={address.label ?? `${address.firstName} ${address.lastName}`}
            description={formatAddressLine(address)}
          />
        ))}
        <RadioCard
          name="savedAddressChoice"
          value={NEW_ADDRESS_CHOICE}
          checked={value === NEW_ADDRESS_CHOICE}
          onChange={() => onValueChange(NEW_ADDRESS_CHOICE)}
          title="New address"
          description="Deliver somewhere else"
        />
      </div>
    </RadioGroup>
  );
}
