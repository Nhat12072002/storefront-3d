/**
 * The address book form reuses checkout's AddressFields, which name their inputs for an address
 * group ("shippingAddress.city"), while saveAddressAction reads the plain names ("city"). These two
 * functions translate between them: the names on the way to the action, the errors on the way back.
 */
import type { AddressField, AddressGroup, FieldErrors } from "@/components/checkout/form-values";

/** The group whose field names the address book form borrows. */
export const ADDRESS_BOOK_GROUP: AddressGroup = "shippingAddress";

const PREFIX = `${ADDRESS_BOOK_GROUP}.`;

/**
 * The fields AddressFields draws. The phone is not one of them: the address book form names its
 * own phone input "phone". Listed here rather than read from src/lib/validation/checkout.ts, which
 * would bring zod into the browser for one list; the AddressField type keeps the names in step.
 */
const GROUP_FIELDS: ReadonlySet<string> = new Set<AddressField>([
  "firstName",
  "lastName",
  "company",
  "line1",
  "line2",
  "city",
  "region",
  "postalCode",
  "country",
]);

/** The form's data with the group prefix removed, as saveAddressAction reads it. */
export function toAddressBookFormData(source: FormData): FormData {
  const target = new FormData();
  for (const [name, value] of source) target.append(name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name, value);
  return target;
}

/** The action's field errors under the names AddressFields looks them up by. */
export function toAddressFieldErrors(fieldErrors: FieldErrors): FieldErrors {
  if (!fieldErrors) return undefined;
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([name, messages]) => [GROUP_FIELDS.has(name) ? `${PREFIX}${name}` : name, messages]),
  );
}
