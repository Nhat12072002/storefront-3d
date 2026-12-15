/**
 * Identity and account DTOs.
 */
import type { Role } from "@/generated/prisma/enums";

/** The signed-in user as exposed to components. Never includes the password hash or session token. */
export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
}

export interface AccountProfileDTO extends SessionUser {
  phone: string | null;
  marketingOptIn: boolean;
  createdAt: string;
}

export interface AddressDTO {
  id: string;
  label: string | null;
  firstName: string;
  lastName: string;
  company: string | null;
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string;
  country: string;
  phone: string | null;
  isDefaultShipping: boolean;
  isDefaultBilling: boolean;
}

/** Sign-in facts of the signed-in customer, for the security part of the account settings. */
export interface AccountSecurityDTO {
  /** Unexpired sessions of the account, this browser included. */
  activeSessionCount: number;
  /** When the account last signed in (ISO-8601), or null when it never has. */
  lastSignInAt: string | null;
  /**
   * The current password was set by staff (at creation or an admin reset) and the holder has not
   * replaced it yet. Only ever the holder's own flag, in their own settings.
   */
  passwordChangeRequired: boolean;
}

/** Row in the admin customer table. */
export interface CustomerSummaryDTO {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  orderCount: number;
  /** Lifetime spend on paid orders, cents. */
  totalSpent: number;
  createdAt: string;
  lastOrderAt: string | null;
}
