import "server-only";

import { Prisma } from "@/generated/prisma/client";

const UNIQUE_CONSTRAINT_VIOLATION = "P2002";
/** "Transaction failed due to a write conflict or a deadlock. Please retry your transaction." */
const TRANSACTION_WRITE_CONFLICT = "P2034";

export function isUniqueConstraintViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_CONSTRAINT_VIOLATION;
}

/** True for failures that a second attempt of the same transaction can get past. */
export function isRetryableTransactionError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === TRANSACTION_WRITE_CONFLICT;
}
