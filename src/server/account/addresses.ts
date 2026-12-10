import "server-only";

import { io } from "next/cache";

import { routes } from "@/config/routes";
import type { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { AddressBookEntryInput, DefaultAddressInput } from "@/lib/validation/account";
import { lockRowsForUpdate } from "@/server/db/dialect";
import type { AddressDTO, SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";

import { addressOrderBy, addressSelect, toAddressDTO } from "./mappers";

/** Enough for home, work, family and a few gift addresses; stops a script from filling the table. */
export const MAX_SAVED_ADDRESSES = 20;
const ADDRESS_NOT_FOUND_MESSAGE = "This address is no longer in your address book.";

type Tx = Prisma.TransactionClient;

/**
 * Every change to an address book starts by locking the account's row, so two changes to one book take
 * turns: otherwise, on PostgreSQL, two "make default" requests could each clear the old default and
 * leave two, and two first addresses could both become the default or pass the size limit.
 */
function lockAddressBook(tx: Tx, user: SessionUser): Promise<void> {
  return lockRowsForUpdate(tx, "User", [user.id]);
}

/**
 * The signed-in customer's address book: default shipping first, then default billing, then the most
 * recently changed. Signed out: redirects to sign-in. Request-time: render inside `<Suspense>`.
 */
export async function getAddressBook(returnTo: string = routes.accountAddresses()): Promise<AddressDTO[]> {
  const user = await requireUser(returnTo);
  await io();
  const rows = await db.address.findMany({ where: { userId: user.id }, orderBy: addressOrderBy, select: addressSelect });
  return rows.map(toAddressDTO);
}

function ownedAddress(tx: Tx, user: SessionUser, addressId: string) {
  return tx.address.findFirst({
    where: { id: addressId, userId: user.id },
    select: { id: true, isDefaultShipping: true, isDefaultBilling: true },
  });
}

/** One default of each kind per account: claiming it releases it everywhere else. */
async function releaseDefaults(tx: Tx, userId: string, entry: Pick<AddressBookEntryInput, "isDefaultShipping" | "isDefaultBilling">) {
  if (entry.isDefaultShipping) {
    await tx.address.updateMany({ where: { userId, isDefaultShipping: true }, data: { isDefaultShipping: false } });
  }
  if (entry.isDefaultBilling) {
    await tx.address.updateMany({ where: { userId, isDefaultBilling: true }, data: { isDefaultBilling: false } });
  }
}

/**
 * Add an address (no `addressId`) or change one of the customer's own. The first address becomes the
 * default for shipping and billing; checking a default box moves that default here.
 */
export async function saveAddress(
  user: SessionUser,
  request: { addressId: string | null; entry: AddressBookEntryInput },
): Promise<ActionResult<AddressDTO>> {
  const { addressId, entry } = request;
  return db.$transaction(async (tx): Promise<ActionResult<AddressDTO>> => {
    await lockAddressBook(tx, user);
    if (addressId) {
      const current = await ownedAddress(tx, user, addressId);
      if (!current) return fail("NOT_FOUND", ADDRESS_NOT_FOUND_MESSAGE);
      // A default moves by choosing another address, never by unticking it, so one always exists.
      const data = {
        ...entry,
        isDefaultShipping: entry.isDefaultShipping || current.isDefaultShipping,
        isDefaultBilling: entry.isDefaultBilling || current.isDefaultBilling,
      };
      await releaseDefaults(tx, user.id, data);
      const row = await tx.address.update({ where: { id: addressId }, data, select: addressSelect });
      return ok(toAddressDTO(row), "Address saved.");
    }
    const count = await tx.address.count({ where: { userId: user.id } });
    if (count >= MAX_SAVED_ADDRESSES) {
      return fail("CONFLICT", `Your address book is full (${MAX_SAVED_ADDRESSES} addresses). Remove one to add another.`);
    }
    const isFirst = count === 0;
    const data = { ...entry, isDefaultShipping: entry.isDefaultShipping || isFirst, isDefaultBilling: entry.isDefaultBilling || isFirst };
    await releaseDefaults(tx, user.id, data);
    const row = await tx.address.create({ data: { ...data, userId: user.id }, select: addressSelect });
    return ok(toAddressDTO(row), "Address added.");
  });
}

/** The most recently changed remaining address takes over a default the deleted one held. */
async function promoteSuccessor(tx: Tx, userId: string, kind: "isDefaultShipping" | "isDefaultBilling") {
  const successor = await tx.address.findFirst({ where: { userId }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], select: { id: true } });
  if (successor) await tx.address.update({ where: { id: successor.id }, data: { [kind]: true } });
}

/** Remove one of the customer's addresses; a default it held passes to the most recent remaining one. */
export async function deleteAddress(user: SessionUser, addressId: string): Promise<ActionResult> {
  return db.$transaction(async (tx): Promise<ActionResult> => {
    await lockAddressBook(tx, user);
    const address = await ownedAddress(tx, user, addressId);
    if (!address) return fail("NOT_FOUND", ADDRESS_NOT_FOUND_MESSAGE);
    await tx.address.delete({ where: { id: address.id } });
    if (address.isDefaultShipping) await promoteSuccessor(tx, user.id, "isDefaultShipping");
    if (address.isDefaultBilling) await promoteSuccessor(tx, user.id, "isDefaultBilling");
    return ok(undefined, "Address removed.");
  });
}

/** Make one of the customer's addresses the default for shipping or for billing. */
export async function setDefaultAddress(user: SessionUser, input: DefaultAddressInput): Promise<ActionResult> {
  const isShipping = input.kind === "shipping";
  return db.$transaction(async (tx): Promise<ActionResult> => {
    await lockAddressBook(tx, user);
    if (!(await ownedAddress(tx, user, input.addressId))) return fail("NOT_FOUND", ADDRESS_NOT_FOUND_MESSAGE);
    await releaseDefaults(tx, user.id, { isDefaultShipping: isShipping, isDefaultBilling: !isShipping });
    await tx.address.update({
      where: { id: input.addressId },
      data: isShipping ? { isDefaultShipping: true } : { isDefaultBilling: true },
    });
    return ok(undefined, isShipping ? "Default shipping address changed." : "Default billing address changed.");
  });
}
