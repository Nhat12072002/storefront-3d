"use server";

import { refresh, updateTag } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import { sessionUserTag } from "@/lib/auth/session";
import {
  ADDRESS_BOOK_CHECKBOX_FIELDS,
  ADDRESS_BOOK_TEXT_FIELDS,
  addressBookEntrySchema,
  addressIdSchema,
  changePasswordSchema,
  defaultAddressSchema,
  isFormChecked,
  profileSchema,
  readFormFields,
  readFormText,
  type DefaultAddressInput,
} from "@/lib/validation/account";
import { toFieldErrors } from "@/lib/validation/address";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import {
  changePassword,
  deleteAddress,
  saveAddress,
  setDefaultAddress,
  signOutOtherDevices,
  updateProfile,
} from "@/server/account";
import type { AccountProfileDTO, AddressDTO } from "@/types/account";
import { fail, type ActionResult, type FormState } from "@/types/action";

/*
 * Account actions for the signed-in customer. Each one re-checks the session (actions are public
 * endpoints), validates, calls the account service, then re-renders the current route (`refresh`) so
 * every uncached account read on the page shows the change; a changed name also expires the cached
 * session user (`sessionUserTag`) behind the header greeting.
 */

const SIGNED_OUT_MESSAGE = "Your session has ended. Sign in again to continue.";

function signedOut<TData>(values?: Record<string, string>): FormState<TData> {
  return { status: "error", message: SIGNED_OUT_MESSAGE, values };
}

/** Fields: firstName, lastName, phone, marketingOptIn (checkbox). */
export async function updateProfileAction(
  _previous: FormState<AccountProfileDTO>,
  formData: FormData,
): Promise<FormState<AccountProfileDTO>> {
  const text = readFormFields(formData, ["firstName", "lastName", "phone"]);
  const marketingOptIn = isFormChecked(formData, "marketingOptIn");
  const values = { ...text, marketingOptIn: marketingOptIn ? "on" : "" };
  const user = await getCurrentUser();
  if (!user) return signedOut(values);

  const parsed = profileSchema.safeParse({ ...text, marketingOptIn });
  if (!parsed.success) return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };
  const result = await updateProfile(user, parsed.data);
  if (!result.ok) return { status: "error", message: result.error.message, values };

  updateTag(sessionUserTag(user.id));
  refresh();
  return { status: "success", message: result.message, data: result.data, values };
}

/** Fields: currentPassword, newPassword. Signs every other device out. */
export async function changePasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return signedOut();

  const parsed = changePasswordSchema.safeParse({
    currentPassword: readFormText(formData, "currentPassword"),
    newPassword: readFormText(formData, "newPassword"),
  });
  if (!parsed.success) return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error) };
  const result = await changePassword(user, parsed.data);
  if (!result.ok) {
    const { message, fieldErrors } = result.error;
    return { status: "error", message, fieldErrors };
  }

  updateTag(sessionUserTag(user.id));
  refresh();
  return { status: "success", message: result.message };
}

export async function signOutOtherDevicesAction(): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("UNAUTHENTICATED", SIGNED_OUT_MESSAGE);
  const result = await signOutOtherDevices(user);
  updateTag(sessionUserTag(user.id));
  refresh();
  return result;
}

/**
 * Add or change an address book entry. Fields: addressId (hidden, empty to add), label, the postal
 * address fields of checkout, isDefaultShipping and isDefaultBilling (checkboxes).
 */
export async function saveAddressAction(
  _previous: FormState<AddressDTO>,
  formData: FormData,
): Promise<FormState<AddressDTO>> {
  const text = readFormFields(formData, ADDRESS_BOOK_TEXT_FIELDS);
  const defaults = Object.fromEntries(
    ADDRESS_BOOK_CHECKBOX_FIELDS.map((name) => [name, isFormChecked(formData, name)]),
  ) as Record<(typeof ADDRESS_BOOK_CHECKBOX_FIELDS)[number], boolean>;
  const addressId = readFormText(formData, "addressId") || null;
  const values: Record<string, string> = { ...text, addressId: addressId ?? "" };
  for (const [name, isChecked] of Object.entries(defaults)) values[name] = isChecked ? "on" : "";

  const user = await getCurrentUser();
  if (!user) return signedOut(values);
  const parsed = addressBookEntrySchema.safeParse({ ...text, ...defaults });
  if (!parsed.success) return { status: "error", message: CHECK_FIELDS_MESSAGE, fieldErrors: toFieldErrors(parsed.error), values };

  const result = await saveAddress(user, { addressId, entry: parsed.data });
  if (!result.ok) return { status: "error", message: result.error.message, values };
  refresh();
  return { status: "success", message: result.message, data: result.data, values };
}

export async function deleteAddressAction(input: { addressId: string }): Promise<ActionResult> {
  const parsed = addressIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Choose an address to remove.", toFieldErrors(parsed.error));
  const user = await getCurrentUser();
  if (!user) return fail("UNAUTHENTICATED", SIGNED_OUT_MESSAGE);

  const result = await deleteAddress(user, parsed.data.addressId);
  if (result.ok) refresh();
  return result;
}

export async function setDefaultAddressAction(input: DefaultAddressInput): Promise<ActionResult> {
  const parsed = defaultAddressSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Choose an address.", toFieldErrors(parsed.error));
  const user = await getCurrentUser();
  if (!user) return fail("UNAUTHENTICATED", SIGNED_OUT_MESSAGE);

  const result = await setDefaultAddress(user, parsed.data);
  if (result.ok) refresh();
  return result;
}
