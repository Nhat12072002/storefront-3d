import { describe, expect, it } from "vitest";

import { DENY_MESSAGES } from "@/domain/access";
import { Prisma } from "@/generated/prisma/client";
import {
  ACCESS_EMAIL_TAKEN_MESSAGE,
  ACCESS_RETRY_MESSAGE,
  ACCESS_TARGET_GONE_MESSAGE,
  ROLE_NAME_TAKEN_MESSAGE,
  mapAccessWriteError,
} from "@/server/admin/access/lock";
import { fail } from "@/types/action";

/**
 * Which database refusals an access write answers instead of throwing (src/server/admin/access/lock.ts),
 * as the Prisma client raises them. The message is the client's and never read.
 */

function refusal(code: string, meta?: Record<string, unknown>): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("A database refusal.", { code, clientVersion: "test", meta });
}

describe("access write errors", () => {
  // The pg adapter reports PostgreSQL's deadlock (40P01) and serialization failure (40001) alike, as a
  // write conflict. The transaction rolled back whole, so the actor may simply try again.
  it("answers a deadlock or a serialization failure as a conflict to try again", () => {
    expect(mapAccessWriteError(refusal("P2034"))).toEqual(fail("CONFLICT", ACCESS_RETRY_MESSAGE));
  });

  it("answers a taken email or role name, a role in use and a row gone", () => {
    expect(mapAccessWriteError(refusal("P2002", { modelName: "User" }))).toEqual(
      fail("CONFLICT", ACCESS_EMAIL_TAKEN_MESSAGE, { email: [ACCESS_EMAIL_TAKEN_MESSAGE] }),
    );
    expect(mapAccessWriteError(refusal("P2002", { table: "StaffRole" }))).toEqual(
      fail("CONFLICT", ROLE_NAME_TAKEN_MESSAGE, { name: [ROLE_NAME_TAKEN_MESSAGE] }),
    );
    expect(mapAccessWriteError(refusal("P2003"))).toEqual(fail("CONFLICT", DENY_MESSAGES.role_in_use));
    expect(mapAccessWriteError(refusal("P2025"))).toEqual(fail("NOT_FOUND", ACCESS_TARGET_GONE_MESSAGE));
  });

  it("leaves anything else thrown", () => {
    expect(mapAccessWriteError(refusal("P2002", { modelName: "Session" }))).toBeNull();
    expect(mapAccessWriteError(refusal("P2010"))).toBeNull();
    expect(mapAccessWriteError(new Error("deadlock detected"))).toBeNull();
  });
});
