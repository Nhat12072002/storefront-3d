/**
 * What the staff scripts (seed-staff.ts and grant-owner.ts) share: which database they write to and
 * whether they may, the lock the admin's access writes take, a hidden terminal prompt, and how a
 * failure is printed.
 *
 * Both scripts print email addresses and role names only. A database URL can hold a password, so no
 * message here prints one: it names the variable it came from.
 */
import path from "node:path";
import readline from "node:readline";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";

import { OWNER_ROLE_ID } from "@/domain/access/presets";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { databaseProviderOf, isLocalPostgres, isLocalSqliteFile, type DatabaseProvider } from "@/lib/database-url";

import { createSeedClient } from "../../prisma/seed-data/support/client";
import { SeedConfigError } from "../../prisma/seed-data/support/errors";

/** A problem the operator can fix from its message alone, printed as one line. */
export class ScriptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScriptError";
  }
}

/** What a script reads and writes outside its arguments, so tests can hand in their own. */
export interface ScriptIo {
  env: NodeJS.ProcessEnv;
  /** Prints one line of the report. */
  log: (line: string) => void;
  /** A Prisma client on the target. Tests hand in one on a scratch database. */
  connect: (databaseUrl: string) => PrismaClient;
}

export function processIo(): ScriptIo {
  return { env: process.env, log: (line) => console.log(line), connect: (databaseUrl) => createSeedClient(databaseUrl) };
}

export interface ScriptTarget {
  databaseUrl: string;
  provider: DatabaseProvider;
  /** A SQLite file, or a PostgreSQL server on this machine. */
  isLocal: boolean;
}

/**
 * Where the script writes: DIRECT_DATABASE_URL when set, as Prisma Migrate does (prisma7.config.ts),
 * since hosted PostgreSQL hands the app a pooled URL and operators a direct one; else DATABASE_URL.
 * Anything but a "file:" SQLite file or PostgreSQL on localhost needs `--remote`: a flag on the
 * command, so it cannot linger in a shell the way an environment variable does.
 */
export function readScriptTarget(env: NodeJS.ProcessEnv, options: { remote: boolean }): ScriptTarget {
  const variable = env.DIRECT_DATABASE_URL ? "DIRECT_DATABASE_URL" : "DATABASE_URL";
  const databaseUrl = env[variable];
  if (!databaseUrl) throw new ScriptError("DATABASE_URL is not set. Copy .env.example to .env, or set it for this run.");
  let provider: DatabaseProvider;
  try {
    provider = databaseProviderOf(databaseUrl);
  } catch (error) {
    // The message names the URL's scheme only, never the URL.
    throw new ScriptError(error instanceof Error ? error.message.replace("DATABASE_URL", variable) : `${variable} is not a database URL.`);
  }
  const isLocal = isLocalSqliteFile(databaseUrl) || isLocalPostgres(databaseUrl);
  if (!isLocal && !options.remote) {
    throw new ScriptError(
      `Refusing to write: ${variable} is not a local database (a "file:" SQLite file or PostgreSQL on localhost). ` +
        "Add --remote if that is the database you mean.",
    );
  }
  return { databaseUrl, provider, isLocal };
}

const PROVIDER_NAMES: Readonly<Record<DatabaseProvider, string>> = { sqlite: "SQLite", postgresql: "PostgreSQL" };

/** "a local SQLite database", "a remote PostgreSQL database": what the report says it wrote to. */
export function describeTarget(target: ScriptTarget): string {
  return `a ${target.isLocal ? "local" : "remote"} ${PROVIDER_NAMES[target.provider]} database`;
}

/**
 * Take the lock every access write in the admin takes first (withAccessChange in
 * src/server/admin/access/lock.ts, through the Owner role's row), so a script's change cannot
 * interleave with one made in the admin. PostgreSQL only: SQLite lets one write at a time anyway.
 */
export async function lockAccessWrites(tx: Prisma.TransactionClient, provider: DatabaseProvider): Promise<void> {
  if (provider !== "postgresql") return;
  await tx.$queryRaw`SELECT 1 FROM "StaffRole" WHERE "id" = ${OWNER_ROLE_ID} FOR NO KEY UPDATE`;
}

export const NOT_A_TERMINAL_MESSAGE =
  "The new password is read from a hidden prompt, and standard input is not a terminal. Run this in an interactive terminal.";

/** The streams of a prompt: a terminal, or what a test hands in. */
export interface PromptStreams {
  input: NodeJS.ReadableStream & { isTTY?: boolean };
  output: NodeJS.WritableStream;
}

/**
 * Ask `question` on the terminal and read one line without echoing it. Refuses when the input is not a
 * terminal: a password piped in would sit in a file or the shell history. Ctrl+C cancels.
 */
export function readHiddenLine(question: string, streams: PromptStreams = { input: process.stdin, output: process.stdout }): Promise<string> {
  if (!streams.input.isTTY) return Promise.reject(new ScriptError(NOT_A_TERMINAL_MESSAGE));
  return new Promise((resolve, reject) => {
    let muted = false;
    let answered = false;
    // readline echoes every key to its output: this one passes the question through and drops the rest.
    const echo = new Writable({
      write(chunk: Buffer | string, _encoding: BufferEncoding, done: () => void) {
        if (!muted) streams.output.write(chunk);
        done();
      },
    });
    const prompt = readline.createInterface({ input: streams.input, output: echo, terminal: true });
    prompt.on("SIGINT", () => prompt.close());
    prompt.on("close", () => {
      if (answered) return;
      streams.output.write("\n");
      reject(new ScriptError("Cancelled. Nothing was changed."));
    });
    prompt.question(question, (answer) => {
      answered = true;
      muted = false;
      streams.output.write("\n");
      prompt.close();
      resolve(answer);
    });
    muted = true;
  });
}

/** True when the module at `moduleUrl` is the script node was started with, not an import. */
export function isEntryPoint(moduleUrl: string): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(moduleUrl);
}

/** One line for a failure: the message of an expected error, else the last line of the message. */
export function errorLine(error: unknown): string {
  if (error instanceof ScriptError || error instanceof SeedConfigError) return error.message;
  const message = error instanceof Error ? error.message : String(error);
  const lines = message.split("\n").map((line) => line.trim()).filter(Boolean);
  return lines.at(-1) ?? "failed without a message.";
}

/**
 * Run a script's main: load .env first, as the seed and the Prisma CLI do (it never overrides what the
 * shell set), then print a failure as one line and exit with 1. The .env file is loaded here, not at
 * import, so a test importing the script reads nothing from it.
 */
export function runAsScript(name: string, main: () => Promise<void>): void {
  import("dotenv/config")
    .then(main)
    .catch((error: unknown) => {
      console.error(`${name}: ${errorLine(error)}`);
      process.exitCode = 1;
    });
}
