/**
 * User, StaffMember and Address rows. The admin, the demo customer and the staff test accounts get the
 * password hashes made from the SEED_* variables; generated customers get a hash that no password
 * matches, so nobody can sign in as them. The admin holds the Owner role, each staff test account its
 * preset.
 */
import { legacyRoleFor } from "@/domain/access/legacy-role";
import { OWNER_ROLE_ID } from "@/domain/access/presets";
import type { Prisma } from "@/generated/prisma/client";
import type { AddressSnapshot } from "@/types/order";

import type { SeedAccountProfile } from "../people/accounts";
import { latest, minutesBefore } from "../support/clock";
import { seedId } from "../support/ids";
import { lockedPasswordHash } from "../support/passwords";

import type { GeneratedOrder } from "./orders/history";
import type { Person } from "./people";

/** Customers sign in a few minutes before they check out. */
const SIGN_IN_MINUTES_BEFORE_ORDER = 6;

export interface SeedAccount {
  person: Person;
  /** The staff role the account holds (a preset id); null for customers. */
  roleId: string | null;
  /** Hash from the SEED_* password; omitted for generated customers, who cannot sign in. */
  passwordHash?: string;
  /** Fixed profile of the admin, the demo customer and the staff test accounts. */
  profile?: SeedAccountProfile;
}

interface AddressFlags {
  label: string | null;
  isDefaultShipping: boolean;
  isDefaultBilling: boolean;
}

function requireAccountFields(person: Person): { userId: string; createdAt: Date } {
  if (!person.userId || !person.createdAt) throw new Error(`${person.email} is not an account holder.`);
  return { userId: person.userId, createdAt: person.createdAt };
}

function lastOrderAt(orders: readonly GeneratedOrder[], userId: string): Date | null {
  return orders.reduce<Date | null>(
    (last, order) => (order.customer.userId === userId && (!last || order.placedAt > last) ? order.placedAt : last),
    null,
  );
}

/** The profile's last sign-in, moved later if the account placed an order after it. */
function lastLoginAt(account: SeedAccount, orders: readonly GeneratedOrder[], now: Date): Date {
  const { userId, createdAt } = requireAccountFields(account.person);
  const fromProfile = account.profile ? minutesBefore(now, account.profile.lastLoginMinutesAgo) : createdAt;
  const ordered = lastOrderAt(orders, userId);
  return ordered ? latest(fromProfile, minutesBefore(ordered, SIGN_IN_MINUTES_BEFORE_ORDER)) : fromProfile;
}

export function buildUserRows(
  accounts: readonly SeedAccount[],
  orders: readonly GeneratedOrder[],
  now: Date,
): Prisma.UserCreateManyInput[] {
  return accounts.map((account) => {
    const { person } = account;
    const { userId, createdAt } = requireAccountFields(person);
    const signedInAt = lastLoginAt(account, orders, now);
    return {
      id: userId,
      email: person.email,
      passwordHash: account.passwordHash ?? lockedPasswordHash(person.email),
      firstName: person.firstName,
      lastName: person.lastName,
      phone: person.phone,
      // The 0.3 admin flag, mirrored from the role: never what anything authorizes on.
      role: legacyRoleFor({ isOwner: account.roleId === OWNER_ROLE_ID, isDisabled: false }),
      // The operator chose every seeded password, so none has to be changed at the first sign-in.
      passwordChangeRequired: false,
      marketingOptIn: person.marketingOptIn,
      lastLoginAt: signedInAt,
      createdAt,
      // Signing in writes lastLoginAt, which moves updatedAt with it.
      updatedAt: signedInAt,
    };
  });
}

/**
 * One membership per staff account. Seeded staff have held their role since the account was made,
 * which keeps the rows the same for every run on the same day.
 */
export function buildStaffMemberRows(accounts: readonly SeedAccount[]): Prisma.StaffMemberCreateManyInput[] {
  return accounts.flatMap((account) => {
    if (!account.roleId) return [];
    const { userId, createdAt } = requireAccountFields(account.person);
    return [{ userId, roleId: account.roleId, assignedAt: createdAt, assignedById: null }];
  });
}

function addressFlags(account: SeedAccount, index: number, label: string | null): AddressFlags {
  const authored = account.profile?.addresses[index];
  if (authored) return { label: authored.label, isDefaultShipping: authored.isDefaultShipping, isDefaultBilling: authored.isDefaultBilling };
  return { label, isDefaultShipping: index === 0, isDefaultBilling: index === 0 };
}

function addressRow(
  account: SeedAccount,
  index: number,
  address: AddressSnapshot & { label: string | null },
): Prisma.AddressCreateManyInput {
  const { userId, createdAt } = requireAccountFields(account.person);
  return {
    id: seedId("address", `${account.person.email}:${index}`),
    userId,
    ...addressFlags(account, index, address.label),
    firstName: address.firstName,
    lastName: address.lastName,
    company: address.company ?? null,
    line1: address.line1,
    line2: address.line2 ?? null,
    city: address.city,
    region: address.region ?? null,
    postalCode: address.postalCode,
    country: address.country,
    phone: address.phone ?? null,
    createdAt,
    updatedAt: createdAt,
  };
}

export function buildAddressRows(accounts: readonly SeedAccount[]): Prisma.AddressCreateManyInput[] {
  return accounts.flatMap((account) => account.person.addresses.map((address, index) => addressRow(account, index, address)));
}
