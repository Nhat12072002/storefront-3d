"use client";

import { useState, type ChangeEvent } from "react";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { REGIONS_BY_COUNTRY } from "@/config/regions";
import { SHIPPING_COUNTRIES } from "@/config/store";
import type { ShippingDestination } from "@/types/cart";

import {
  DEFAULT_COUNTRY_CODE,
  fieldError,
  type AddressDefaults,
  type AddressField,
  type AddressGroup,
  type FieldErrors,
} from "./form-values";

/** The browser's autofill section for each group, so it never mixes the two addresses. */
const AUTOFILL_SECTION: Record<AddressGroup, string> = { shippingAddress: "shipping", billingAddress: "billing" };

/** What the region is called in the countries where the store needs one for tax. */
const REGION_LABELS: Record<string, string> = { US: "State", CA: "Province", AU: "State or territory" };
const FREE_REGION_LABEL = "Region";
const NAME_MAX_LENGTH = 60;
const LINE_MAX_LENGTH = 120;
const POSTAL_CODE_MAX_LENGTH = 12;

/** Name, autofill token and error of each field of one address group. */
interface FieldNaming {
  nameOf: (field: AddressField) => string;
  autofill: (token: string) => string;
  errorOf: (field: AddressField) => string | null;
}

function fieldNaming(group: AddressGroup, errors: FieldErrors): FieldNaming {
  const nameOf = (field: AddressField) => `${group}.${field}`;
  return {
    nameOf,
    autofill: (token) => `${AUTOFILL_SECTION[group]} ${token}`,
    errorOf: (field) => fieldError(errors, nameOf(field)),
  };
}

interface TextFieldProps {
  naming: FieldNaming;
  field: AddressField;
  label: string;
  autofill: string;
  defaultValue: string | undefined;
  isOptional?: boolean;
  maxLength?: number;
  className?: string;
}

function AddressTextField({ naming, field, label, autofill, defaultValue, isOptional = false, maxLength = NAME_MAX_LENGTH, className }: TextFieldProps) {
  return (
    <Field label={label} error={naming.errorOf(field)} isRequired={!isOptional} isOptional={isOptional} className={className}>
      <Input name={naming.nameOf(field)} autoComplete={naming.autofill(autofill)} defaultValue={defaultValue} maxLength={maxLength} />
    </Field>
  );
}

interface RegionFieldProps {
  naming: FieldNaming;
  country: string;
  region: string;
  /** The free-text region typed before, shown only while the country is still the one it belongs to. */
  freeTextDefault: string | undefined;
  onRegionChange: (event: ChangeEvent<HTMLSelectElement>) => void;
}

/** A select of states where tax needs one (US, CA, AU); an optional free-text region elsewhere. */
function RegionField({ naming, country, region, freeTextDefault, onRegionChange }: RegionFieldProps) {
  const regions = REGIONS_BY_COUNTRY[country];
  if (!regions) {
    return (
      <Field label={FREE_REGION_LABEL} error={naming.errorOf("region")} isOptional>
        <Input key={country} name={naming.nameOf("region")} autoComplete={naming.autofill("address-level1")} defaultValue={freeTextDefault} maxLength={NAME_MAX_LENGTH} />
      </Field>
    );
  }
  return (
    <Field label={REGION_LABELS[country] ?? FREE_REGION_LABEL} error={naming.errorOf("region")} isRequired>
      <Select name={naming.nameOf("region")} autoComplete={naming.autofill("address-level1")} value={region} onChange={onRegionChange}>
        <option value="">Select one</option>
        {regions.map((option) => (
          <option key={option.code} value={option.code}>
            {option.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export interface AddressFieldsProps {
  group: AddressGroup;
  defaults: AddressDefaults;
  errors?: FieldErrors;
  /** Called when the country or the state changes: the delivery address drives shipping and tax. */
  onDestinationChange?: (destination: ShippingDestination) => void;
}

/**
 * A postal address in the field names the checkout action reads (`shippingAddress.city`, …). Country
 * and state are controlled, because they choose the region list and reprice the order; every other
 * field is uncontrolled and keeps what the shopper typed. Remount it (`key`) to load a saved address.
 */
export function AddressFields({ group, defaults, errors, onDestinationChange }: AddressFieldsProps) {
  const [country, setCountry] = useState(defaults.country || DEFAULT_COUNTRY_CODE);
  const [region, setRegion] = useState(defaults.region ?? "");
  const naming = fieldNaming(group, errors);

  const handleCountryChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setCountry(event.target.value);
    setRegion("");
    onDestinationChange?.({ country: event.target.value, region: null });
  };

  const handleRegionChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setRegion(event.target.value);
    onDestinationChange?.({ country, region: event.target.value || null });
  };

  return (
    <div className="grid gap-x-gutter gap-y-6 sm:grid-cols-2">
      <AddressTextField naming={naming} field="firstName" label="First name" autofill="given-name" defaultValue={defaults.firstName} />
      <AddressTextField naming={naming} field="lastName" label="Last name" autofill="family-name" defaultValue={defaults.lastName} />
      <AddressTextField naming={naming} field="line1" label="Street address" autofill="address-line1" defaultValue={defaults.line1} maxLength={LINE_MAX_LENGTH} className="sm:col-span-2" />
      <AddressTextField naming={naming} field="line2" label="Apartment, suite or floor" autofill="address-line2" defaultValue={defaults.line2} maxLength={LINE_MAX_LENGTH} isOptional />
      <AddressTextField naming={naming} field="company" label="Company" autofill="organization" defaultValue={defaults.company} isOptional />
      <AddressTextField naming={naming} field="postalCode" label="Postal code" autofill="postal-code" defaultValue={defaults.postalCode} maxLength={POSTAL_CODE_MAX_LENGTH} />
      <AddressTextField naming={naming} field="city" label="City" autofill="address-level2" defaultValue={defaults.city} />
      <Field label="Country" error={naming.errorOf("country")} isRequired>
        <Select name={naming.nameOf("country")} autoComplete={naming.autofill("country")} value={country} onChange={handleCountryChange}>
          {SHIPPING_COUNTRIES.map((option) => (
            <option key={option.code} value={option.code}>
              {option.name}
            </option>
          ))}
        </Select>
      </Field>
      <RegionField
        naming={naming}
        country={country}
        region={region}
        freeTextDefault={country === defaults.country ? defaults.region : undefined}
        onRegionChange={handleRegionChange}
      />
    </div>
  );
}
