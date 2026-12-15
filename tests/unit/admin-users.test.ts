import { describe, expect, it } from "vitest";

import { accountName, relativeDaysAgo, roleLabel, summarizeLabels } from "@/components/admin/users/user-format";
import {
  CONFIRM_EMAIL_MESSAGE,
  PASSWORDS_DIFFER_MESSAGE,
  USER_CREATE_FIELD_NAMES,
  USER_LIST,
  USER_PASSWORD_RESET_FIELD_NAMES,
  memberSearchSchema,
  readPostedForm,
  userCreateSchema,
  userDeleteSchema,
  userPasswordResetSchema,
  userRoleChangeSchema,
} from "@/lib/validation/admin/users";

/**
 * The users area's pure parts: the list's URL state, the account forms' inputs (worded for someone
 * filling them in about another person, passwords never echoed back) and the sheet's wording.
 */

const NOW = new Date("2026-06-15T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const ACCOUNT_ID = "cusersunittestaccount00000";

function daysBefore(days: number): string {
  return new Date(NOW.getTime() - days * DAY_MS).toISOString();
}

function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

const NEW_ACCOUNT = {
  firstName: "  Lan ",
  lastName: "Tran",
  email: " Lan.Tran@Example.COM ",
  roleId: "",
  passwordMode: "generate",
  password: "",
  passwordConfirm: "",
  currentPassword: "",
};

describe("the users list's URL state", () => {
  it("starts newest first and reads the role filter as a kind or a role id", () => {
    expect(USER_LIST.parse({})).toMatchObject({ sort: "joined", dir: "desc", filters: {} });
    expect(USER_LIST.parse({ role: "customers" }).filters).toEqual({ role: "customers" });
    expect(USER_LIST.parse({ role: "role-support" }).filters).toEqual({ role: "role-support" });
    // Junk is dropped, not passed on to a query.
    expect(USER_LIST.parse({ role: "../x", status: "gone", signedIn: "1y" }).filters).toEqual({});
    expect(USER_LIST.parse({ status: "password_due", signedIn: "never" }).filters).toEqual({
      status: "password_due",
      signedIn: "never",
    });
  });

  it("sorts by last sign-in and name too", () => {
    expect(USER_LIST.parse({ sort: "lastSignIn" })).toMatchObject({ sort: "lastSignIn", dir: "desc" });
    expect(USER_LIST.parse({ sort: "name" })).toMatchObject({ sort: "name", dir: "asc" });
  });
});

describe("the new account form", () => {
  it("trims names, lower-cases the email and makes no role a customer", () => {
    const parsed = userCreateSchema.parse(NEW_ACCOUNT);
    expect(parsed).toEqual({
      firstName: "Lan",
      lastName: "Tran",
      email: "lan.tran@example.com",
      roleId: null,
      passwordMode: "generate",
      password: null,
      currentPassword: "",
    });
  });

  it("asks about the other person, in their words", () => {
    const result = userCreateSchema.safeParse({ ...NEW_ACCOUNT, firstName: " ", email: "" });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((issue) => issue.message);
    expect(messages).toContain("Enter their first name");
    expect(messages).toContain("Enter their email address");
  });

  it("checks a typed password against the policy and its confirmation, and keeps it as typed", () => {
    const short = userCreateSchema.safeParse({ ...NEW_ACCOUNT, passwordMode: "type", password: "short", passwordConfirm: "short" });
    expect(short.error?.issues).toEqual([expect.objectContaining({ path: ["password"] })]);

    const differ = userCreateSchema.safeParse({
      ...NEW_ACCOUNT,
      passwordMode: "type",
      password: "a long enough password",
      passwordConfirm: "a long enough passw0rd",
    });
    expect(differ.error?.issues).toEqual([expect.objectContaining({ path: ["passwordConfirm"], message: PASSWORDS_DIFFER_MESSAGE })]);

    // Spaces are part of a password: never trimmed.
    const typed = userCreateSchema.parse({
      ...NEW_ACCOUNT,
      passwordMode: "type",
      password: " a long enough password ",
      passwordConfirm: " a long enough password ",
    });
    expect(typed.password).toBe(" a long enough password ");
    expect(typed).not.toHaveProperty("passwordConfirm");
  });

  it("ignores the password fields when the password is generated", () => {
    const parsed = userCreateSchema.parse({ ...NEW_ACCOUNT, password: "typed but unused", passwordConfirm: "other" });
    expect(parsed.password).toBeNull();
  });

  it("refuses an unknown password mode and a malformed role id", () => {
    expect(userCreateSchema.safeParse({ ...NEW_ACCOUNT, passwordMode: "email" }).success).toBe(false);
    expect(userCreateSchema.safeParse({ ...NEW_ACCOUNT, roleId: "../../etc" }).success).toBe(false);
  });
});

describe("the other account inputs", () => {
  it("reads a role change with none as null on either side", () => {
    expect(userRoleChangeSchema.parse({ userId: ACCOUNT_ID, roleId: "", expectedRoleId: "role-support", currentPassword: "" })).toEqual({
      userId: ACCOUNT_ID,
      roleId: null,
      expectedRoleId: "role-support",
      currentPassword: "",
    });
    expect(userRoleChangeSchema.safeParse({ userId: "x y", roleId: "", expectedRoleId: "", currentPassword: "" }).success).toBe(false);
  });

  it("reads a password reset like the new account's password", () => {
    const generated = userPasswordResetSchema.parse({
      userId: ACCOUNT_ID,
      passwordMode: "generate",
      password: "",
      passwordConfirm: "",
      currentPassword: "mine",
    });
    expect(generated).toEqual({ userId: ACCOUNT_ID, passwordMode: "generate", password: null, currentPassword: "mine" });
    const differ = userPasswordResetSchema.safeParse({
      userId: ACCOUNT_ID,
      passwordMode: "type",
      password: "a long enough password",
      passwordConfirm: "",
      currentPassword: "mine",
    });
    expect(differ.success).toBe(false);
  });

  it("caps the typed confirmation of a delete and the member search", () => {
    const tooLong = userDeleteSchema.safeParse({ userId: ACCOUNT_ID, confirmEmail: "x".repeat(400), currentPassword: "" });
    expect(tooLong.error?.issues[0]?.message).toBe(CONFIRM_EMAIL_MESSAGE);
    expect(memberSearchSchema.safeParse({ roleId: "role-support", q: " a " }).success).toBe(false);
    expect(memberSearchSchema.parse({ roleId: "role-support", q: " lan " })).toEqual({ roleId: "role-support", q: "lan" });
  });
});

describe("reading a posted form", () => {
  it("keeps every password out of the values it echoes back", () => {
    const posted = readPostedForm(
      formOf({
        firstName: "Lan",
        email: "lan@example.com",
        password: "typed secret one",
        passwordConfirm: "typed secret one",
        currentPassword: "the actor's own",
      }),
      USER_CREATE_FIELD_NAMES,
    );
    expect(posted.input).toMatchObject({ password: "typed secret one", currentPassword: "the actor's own", lastName: "" });
    expect(posted.values).toEqual({ firstName: "Lan", lastName: "", email: "lan@example.com", roleId: "", passwordMode: "" });
    expect(JSON.stringify(posted.values)).not.toMatch(/secret|own/);

    const reset = readPostedForm(formOf({ userId: ACCOUNT_ID, password: "x", currentPassword: "y" }), USER_PASSWORD_RESET_FIELD_NAMES);
    expect(reset.values).toEqual({ userId: ACCOUNT_ID, passwordMode: "" });
  });

  it("reads a file posted in place of text as empty", () => {
    const form = formOf({ firstName: "Lan" });
    form.set("email", new Blob(["x"]));
    expect(readPostedForm(form, USER_CREATE_FIELD_NAMES).input.email).toBe("");
  });
});

describe("the users area's wording", () => {
  it("says how long ago, coarsely", () => {
    expect(relativeDaysAgo(daysBefore(0.5), NOW)).toBe("Today");
    expect(relativeDaysAgo(daysBefore(1), NOW)).toBe("Yesterday");
    expect(relativeDaysAgo(daysBefore(3), NOW)).toBe("3 days ago");
    expect(relativeDaysAgo(daysBefore(15), NOW)).toBe("2 weeks ago");
    expect(relativeDaysAgo(daysBefore(95), NOW)).toBe("3 months ago");
    expect(relativeDaysAgo(daysBefore(800), NOW)).toBe("2 years ago");
    // A clock a little ahead of the server's is still today.
    expect(relativeDaysAgo(new Date(NOW.getTime() + 60_000).toISOString(), NOW)).toBe("Today");
  });

  it("names the first permissions of a change and counts the rest", () => {
    expect(summarizeLabels([])).toBe("");
    expect(summarizeLabels(["See orders"])).toBe("See orders");
    expect(summarizeLabels(["See orders", "Refund orders"])).toBe("See orders and Refund orders");
    expect(summarizeLabels(["A", "B", "C", "D"])).toBe("A, B, C and D");
    expect(summarizeLabels(["A", "B", "C", "D", "E", "F"])).toBe("A, B, C, D and 2 more");
    expect(summarizeLabels(["A", "B", "C"], 1)).toBe("A and 2 more");
  });

  it("names accounts and roles", () => {
    expect(accountName({ firstName: "Lan", lastName: "Tran" })).toBe("Lan Tran");
    expect(roleLabel(null)).toBe("Customer");
    expect(roleLabel({ id: "role-support", name: "Support", isOwner: false })).toBe("Support");
  });
});
