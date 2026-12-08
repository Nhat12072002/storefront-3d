"use client";

import { Search, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Price } from "@/components/ui/price";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { Radio, RadioCard, RadioGroup } from "@/components/ui/radio";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast-store";
import { SHIPPING_COUNTRIES } from "@/config/store";

const EXPRESS_SHIPPING_CENTS = 1_800;

function SearchField() {
  const [query, setQuery] = useState("");
  return (
    <Field label="Search the store" isLabelHidden>
      <Input
        type="search"
        placeholder="Search headphones, speakers, turntables"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        startIcon={<Search {...ICON_PROPS} className="size-4" />}
        endSlot={
          query ? (
            <IconButton label="Clear search" icon={<X {...ICON_PROPS} className="size-4" />} onClick={() => setQuery("")} />
          ) : null
        }
      />
    </Field>
  );
}

/** Contact details: hint, required, optional and server-error states side by side. */
function ContactFields() {
  return (
    <div className="flex flex-col gap-6">
      <SearchField />
      <Field label="Email" hint="We send the receipt and tracking link here." isRequired>
        <Input type="email" name="email" autoComplete="email" placeholder="you@example.com" />
      </Field>
      <Field label="Full name" error="Enter your name as it appears on your card." isRequired>
        <Input name="name" autoComplete="name" defaultValue="A" />
      </Field>
      <Field label="Country" isRequired>
        <Select name="country" defaultValue="DK" autoComplete="country">
          {SHIPPING_COUNTRIES.map((country) => (
            <option key={country.code} value={country.code}>
              {country.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Delivery note" isOptional hint="Door codes and where to leave the parcel.">
        <Textarea name="note" rows={3} />
      </Field>
    </div>
  );
}

/** Choices: radio cards with prices, plain radios, checkbox, switch and the quantity stepper. */
function ChoiceFields() {
  return (
    <div className="flex flex-col gap-8">
      <RadioGroup legend="Delivery" hint="You can change this until the order is placed.">
        <RadioCard
          name="shipping"
          value="standard"
          defaultChecked
          title="Standard"
          description="2 to 4 working days"
          aside="Free"
        />
        <RadioCard
          name="shipping"
          value="express"
          title="Express"
          description="Next working day"
          aside={<Price amount={EXPRESS_SHIPPING_CENTS} size="sm" />}
        />
      </RadioGroup>
      <RadioGroup legend="Cable length">
        <div className="flex flex-wrap gap-x-6">
          <Radio name="cable" value="1.2" label="1.2 m" defaultChecked />
          <Radio name="cable" value="3" label="3 m" />
          <Radio name="cable" value="none" label="No cable" disabled />
        </div>
      </RadioGroup>
      <div className="flex flex-col gap-2">
        <Checkbox name="updates" label="Email me when it ships" description="One message per order, nothing else." />
        <Switch name="gift" label="Wrap it as a gift" />
      </div>
      <Field label="Quantity">
        <QuantityStepper name="quantity" />
      </Field>
    </div>
  );
}

/** The form fields of the system on a surface ground. Submitting only shows a toast. */
export function FormsDemo() {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    toast({ title: "Form checked", description: "This sheet only shows the fields; nothing was sent." });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-x-gutter gap-y-12 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <ContactFields />
      </div>
      <div className="lg:col-span-5 lg:col-start-8">
        <ChoiceFields />
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-8 lg:col-span-12">
        <Button type="submit">Save details</Button>
        <Button type="reset" variant="ghost">
          Reset
        </Button>
      </div>
    </form>
  );
}
