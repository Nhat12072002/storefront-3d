/**
 * Validation for authentication and the customer account: sign up, sign in, password reset, profile,
 * password change and the address book. A plain module (not "use server"), so forms can import the
 * limits for their native constraints and the actions can import the schemas.
 *
 * Password policy: at least PASSWORD_MIN_LENGTH characters for new passwords, at most
 * PASSWORD_MAX_LENGTH for every password field (bcrypt reads only the first 72 bytes; see
 * src/lib/auth/password.ts). Passwords are never trimmed or echoed back to a form.
 */
import { z } from "zod";

import { addressSchema, phoneSchema } from "./address";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MAX_LENGTH = 60;
export const ADDRESS_LABEL_MAX_LENGTH = 40;
const EMAIL_MAX_LENGTH = 254;
const ID_MAX_LENGTH = 64;
/** Reset tokens are 43 characters; anything far longer is junk and is not sent to the database. */
const TOKEN_MAX_LENGTH = 128;

export const RESET_LINK_INVALID_MESSAGE = "This reset link is no longer valid. Ask for a new one.";

/** Stored lowercase (see prisma/schema.prisma), so "Mira@Example.com" finds its account. */
export const accountEmailSchema = z
  .string({ error: "Enter your email address" })
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address").max(EMAIL_MAX_LENGTH, "Enter a valid email address"));

const newPasswordSchema = z
  .string({ error: "Choose a password" })
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`);

/** Existing passwords are only checked for presence: older accounts may predate the current policy. */
const existingPasswordSchema = (message: string) =>
  z.string({ error: message }).min(1, message).max(PASSWORD_MAX_LENGTH, message);

const nameSchema = (what: string) =>
  z
    .string({ error: `Enter your ${what}` })
    .trim()
    .min(1, `Enter your ${what}`)
    .max(NAME_MAX_LENGTH, `Keep your ${what} under ${NAME_MAX_LENGTH} characters`);

const optionalPhoneSchema = z
  .union([phoneSchema, z.literal("")])
  .optional()
  .transform((value) => (value ? value : null));

export const signInSchema = z.object({
  email: accountEmailSchema,
  password: existingPasswordSchema("Enter your password"),
});

export const signUpSchema = z.object({
  firstName: nameSchema("first name"),
  lastName: nameSchema("last name"),
  email: accountEmailSchema,
  password: newPasswordSchema,
  marketingOptIn: z.boolean(),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const forgotPasswordSchema = z.object({ email: accountEmailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(1, RESET_LINK_INVALID_MESSAGE).max(TOKEN_MAX_LENGTH, RESET_LINK_INVALID_MESSAGE),
  password: newPasswordSchema,
});

export const profileSchema = z.object({
  firstName: nameSchema("first name"),
  lastName: nameSchema("last name"),
  phone: optionalPhoneSchema,
  marketingOptIn: z.boolean(),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: existingPasswordSchema("Enter your current password"),
    newPassword: newPasswordSchema,
  })
  .refine((input) => input.currentPassword !== input.newPassword, {
    path: ["newPassword"],
    message: "Choose a password that differs from the current one",
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/** One entry of the address book: a postal address (shared rules with checkout) plus its label and defaults. */
export const addressBookEntrySchema = addressSchema.safeExtend({
  label: z
    .string()
    .trim()
    .max(ADDRESS_LABEL_MAX_LENGTH, `Keep the label under ${ADDRESS_LABEL_MAX_LENGTH} characters`)
    .optional()
    .transform((value) => (value ? value : null)),
  isDefaultShipping: z.boolean(),
  isDefaultBilling: z.boolean(),
});
export type AddressBookEntryInput = z.infer<typeof addressBookEntrySchema>;

export const addressIdSchema = z.object({
  addressId: z.string().trim().min(1, "Choose an address").max(ID_MAX_LENGTH, "Choose an address"),
});

export const ADDRESS_DEFAULT_KINDS = ["shipping", "billing"] as const;
export type AddressDefaultKind = (typeof ADDRESS_DEFAULT_KINDS)[number];

export const defaultAddressSchema = addressIdSchema.extend({ kind: z.enum(ADDRESS_DEFAULT_KINDS) });
export type DefaultAddressInput = z.infer<typeof defaultAddressSchema>;

/** Field names the address book form posts (the address fields of checkout plus label and defaults). */
export const ADDRESS_BOOK_TEXT_FIELDS = [
  "label",
  "firstName",
  "lastName",
  "company",
  "line1",
  "line2",
  "city",
  "region",
  "postalCode",
  "country",
  "phone",
] as const;
export const ADDRESS_BOOK_CHECKBOX_FIELDS = ["isDefaultShipping", "isDefaultBilling"] as const;

/** A form field as text: missing fields and file uploads become "". */
export function readFormText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** The named text fields of a form, for parsing and for echoing back to the form after an error. */
export function readFormFields<TName extends string>(
  formData: FormData,
  names: readonly TName[],
): Record<TName, string> {
  return Object.fromEntries(names.map((name) => [name, readFormText(formData, name)])) as Record<TName, string>;
}

/** A native checkbox posts "on" when checked and nothing when not. */
export function isFormChecked(formData: FormData, name: string): boolean {
  return formData.get(name) === "on";
}
