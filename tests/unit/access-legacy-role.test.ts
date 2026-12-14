import { describe, expect, it } from "vitest";

import { legacyRoleFor } from "@/domain/access/legacy-role";

describe("legacyRoleFor", () => {
  // A rollback to 0.3.2 authorizes on role === "ADMIN": only an active Owner may read as one.
  it.each([
    [true, false, "ADMIN"],
    [true, true, "CUSTOMER"],
    [false, false, "CUSTOMER"],
    [false, true, "CUSTOMER"],
  ] as const)("isOwner %s, isDisabled %s: %s", (isOwner, isDisabled, expected) => {
    expect(legacyRoleFor({ isOwner, isDisabled })).toBe(expected);
  });
});
