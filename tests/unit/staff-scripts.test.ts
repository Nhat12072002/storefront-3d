import { PassThrough, Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { runGrantOwner, type GrantOwnerIo } from "../../scripts/db/grant-owner";
import {
  NOT_A_TERMINAL_MESSAGE,
  ScriptError,
  errorLine,
  readHiddenLine,
  readScriptTarget,
  type ScriptIo,
} from "../../scripts/db/script-support";
import { runSeedStaff } from "../../scripts/db/seed-staff";

/**
 * The checks `npm run db:seed:staff` and `npm run db:grant-owner` make before they touch a database:
 * arguments, the target, and the hidden prompt. Every io here fails the test if it connects.
 */
const SECRET = "hunter2-correct-horse";

function env(values: Record<string, string>): NodeJS.ProcessEnv {
  return { ...values, NODE_ENV: "test" };
}

function neverConnects(env: NodeJS.ProcessEnv, prompt: Partial<GrantOwnerIo> = {}): GrantOwnerIo {
  return {
    env,
    log: () => undefined,
    connect: () => {
      throw new Error("The script connected before its checks.");
    },
    canPrompt: true,
    readPassword: async () => {
      throw new Error("The script asked for a password before its checks.");
    },
    ...prompt,
  };
}

/** The message a run fails with. */
async function failureOf(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error("The run did not fail.");
}

/** A stream that keeps what is written to it. */
function recorder(): Writable & { text: () => string } {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _encoding, done) {
      chunks.push(chunk.toString());
      done();
    },
  });
  return Object.assign(stream, { text: () => chunks.join("") });
}

describe("the staff scripts' target", () => {
  it("prefers DIRECT_DATABASE_URL, as Prisma Migrate does", () => {
    expect(readScriptTarget(env({ DATABASE_URL: "postgresql://sotto@pooler.example.com/sotto", DIRECT_DATABASE_URL: "file:./prisma/dev.db" }), { remote: false })).toEqual({
      databaseUrl: "file:./prisma/dev.db",
      provider: "sqlite",
      isLocal: true,
    });
    expect(readScriptTarget(env({ DATABASE_URL: "postgresql://sotto@localhost:5432/sotto", DIRECT_DATABASE_URL: "" }), { remote: false })).toMatchObject({
      provider: "postgresql",
      isLocal: true,
    });
  });

  it("refuses a database that is not local without --remote, naming the variable and never the URL", () => {
    const url = `postgresql://sotto:${SECRET}@db.example.com:5432/sotto`;
    expect(() => readScriptTarget(env({ DATABASE_URL: url }), { remote: false })).toThrow(/^Refusing to write: DATABASE_URL is not a local database/);
    expect(() => readScriptTarget(env({ DATABASE_URL: "file:./prisma/dev.db", DIRECT_DATABASE_URL: url }), { remote: false })).toThrow(
      /^Refusing to write: DIRECT_DATABASE_URL is not a local database.*--remote/,
    );
    expect(readScriptTarget(env({ DATABASE_URL: url }), { remote: true })).toMatchObject({ provider: "postgresql", isLocal: false });
    for (const values of [{ DATABASE_URL: url }, { DATABASE_URL: `mysql://sotto:${SECRET}@localhost/sotto` }]) {
      expect(() => readScriptTarget(env(values), { remote: false })).toThrow(ScriptError);
      expect(() => readScriptTarget(env(values), { remote: false })).not.toThrow(SECRET);
    }
    expect(() => readScriptTarget(env({}), { remote: true })).toThrow(/^DATABASE_URL is not set/);
  });

  it("prints a failure as one line", () => {
    expect(errorLine(new ScriptError("No account uses kai@shop.example."))).toBe("No account uses kai@shop.example.");
    expect(errorLine(new Error("Invalid `prisma.user.findUnique()` invocation:\n\n  Can't reach database server\n"))).toBe(
      "Can't reach database server",
    );
  });
});

describe("the hidden password prompt", () => {
  it("refuses when standard input is not a terminal", async () => {
    const output = recorder();
    await expect(readHiddenLine("New password: ", { input: new PassThrough(), output })).rejects.toThrow(NOT_A_TERMINAL_MESSAGE);
    expect(output.text()).toBe("");
  });

  it("shows the question and not what is typed", async () => {
    const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => input });
    const output = recorder();
    const answer = readHiddenLine("New password (hidden): ", { input, output });
    input.write(`${SECRET}\r`);
    await expect(answer).resolves.toBe(SECRET);
    expect(output.text()).toContain("New password (hidden): ");
    expect(output.text()).not.toContain(SECRET);
  });
});

describe("db:grant-owner arguments", () => {
  const local = env({ DATABASE_URL: "file:./prisma/never-opened.db" });

  it("refuses --reset-password without a terminal, before connecting", async () => {
    await expect(runGrantOwner(["--email", "kai@shop.example", "--reset-password"], neverConnects(local, { canPrompt: false }))).rejects.toThrow(
      NOT_A_TERMINAL_MESSAGE,
    );
  });

  it("needs a valid --email, and never echoes an argument it does not know", async () => {
    await expect(runGrantOwner([], neverConnects(local))).rejects.toThrow(/^--email is required\. Usage: npm run db:grant-owner/);
    await expect(runGrantOwner(["--email", "kai"], neverConnects(local))).rejects.toThrow("--email is not a valid email address.");
    for (const argv of [["--email", "kai@shop.example", `--password=${SECRET}`], ["--email", "kai@shop.example", "--reset-password", SECRET]]) {
      const message = await failureOf(runGrantOwner(argv, neverConnects(local)));
      expect(message).toMatch(/^Unknown option or unexpected argument \(a password is never an argument\)/);
      expect(message).not.toContain(SECRET);
    }
  });

  it("refuses a remote database without --remote", async () => {
    await expect(
      runGrantOwner(["--email", "kai@shop.example"], neverConnects(env({ DATABASE_URL: "postgresql://sotto@db.example.com/sotto" }))),
    ).rejects.toThrow(/Add --remote/);
  });
});

describe("db:seed:staff arguments", () => {
  it("takes --remote only, and never echoes an argument it does not know", async () => {
    const io: ScriptIo = neverConnects(env({ DATABASE_URL: "file:./prisma/never-opened.db" }));
    const message = await failureOf(runSeedStaff([`--password=${SECRET}`], io));
    expect(message).toMatch(/^Unknown option or unexpected argument\. Usage: npm run db:seed:staff/);
    expect(message).not.toContain(SECRET);
  });

  // One password for several accounts would open the Admin test account and every role below it at
  // once. A local database keeps the shared SEED_STAFF_PASSWORD (tests/integration/seed-staff.test.ts).
  it("refuses with --remote two staff accounts that share a password, naming the variables only", async () => {
    const remote = { DATABASE_URL: "postgresql://sotto@db.example.com/sotto", SEED_ADMIN_EMAIL: "owner@shop.example" };
    const shared = await failureOf(runSeedStaff(["--remote"], neverConnects(env({ ...remote, SEED_STAFF_PASSWORD: SECRET }))));
    expect(shared).toBe(
      "SEED_STAFF_PASSWORD gives more than one staff test account the same password, which --remote refuses. Set " +
        "SEED_STAFF_ADMIN_PASSWORD, SEED_STAFF_MANAGER_PASSWORD, SEED_STAFF_CATALOG_PASSWORD, SEED_STAFF_WAREHOUSE_PASSWORD, " +
        "SEED_STAFF_SUPPORT_PASSWORD, SEED_STAFF_VIEWER_PASSWORD to a different strong password each.",
    );

    const twice = await failureOf(
      runSeedStaff(
        ["--remote"],
        neverConnects(env({ ...remote, SEED_STAFF_ADMIN_PASSWORD: SECRET, SEED_STAFF_VIEWER_PASSWORD: SECRET, SEED_STAFF_SUPPORT_PASSWORD: `${SECRET}-2` })),
      ),
    );
    expect(twice).toMatch(/^SEED_STAFF_ADMIN_PASSWORD, SEED_STAFF_VIEWER_PASSWORD give more than one staff test account the same password/);
    expect(twice).toMatch(/Set SEED_STAFF_ADMIN_PASSWORD, SEED_STAFF_VIEWER_PASSWORD to a different/);
    for (const message of [shared, twice]) expect(message).not.toContain(SECRET);
  });
});
