import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { profileSelect } from "@/server/account/mappers";

/**
 * Static guards for staff access (0.4.0). Who may do what is decided by permissions (src/domain/access,
 * src/lib/auth/access.ts), never by the legacy `User.role` column, which only mirrors "active Owner" for
 * code written before staff roles. These checks read the source, so a regression fails here before it
 * can ship, whatever the integration suites happen to cover.
 */

const SOURCE_DIR = path.resolve("src");
const SOURCE_FILE = /\.(ts|tsx)$/;
/** Generated code is not ours to police. */
const SKIPPED_DIRS = new Set([path.join(SOURCE_DIR, "generated")]);

/** The only files allowed to name the legacy role values: the mirror itself. */
const LEGACY_ROLE_ALLOW_LIST = new Set(["src/domain/access/legacy-role.ts"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.has(full) ? [] : sourceFiles(full);
    return SOURCE_FILE.test(entry.name) ? [full] : [];
  });
}

const FILES = sourceFiles(SOURCE_DIR).map((file) => ({
  name: path.relative(process.cwd(), file).split(path.sep).join("/"),
  text: readFileSync(file, "utf8"),
}));

/** `file:line` for every line of the source that matches `pattern`. */
function offendingLines(pattern: RegExp, files = FILES): string[] {
  return files.flatMap(({ name, text }) =>
    text.split(/\r?\n/).flatMap((line, index) => (pattern.test(line) ? [`${name}:${index + 1}`] : [])),
  );
}

/** The module's first statement without its quotes and semicolon, skipping blank and comment lines. */
function firstStatement(text: string): string {
  const line = text.split(/\r?\n/).find((candidate) => {
    const trimmed = candidate.trim();
    return trimmed !== "" && !trimmed.startsWith("//") && !trimmed.startsWith("/*") && !trimmed.startsWith("*");
  });
  return (line ?? "").trim().replace(/^["']|["'];?$/g, "");
}

describe("staff access guards in src/", () => {
  it("reads at least the admin, the actions and the services", () => {
    const names = FILES.map((file) => file.name);
    expect(names).toContain("src/lib/auth/access.ts");
    expect(names).toContain("src/actions/admin/orders.ts");
    expect(names).toContain("src/server/admin/index.ts");
  });

  it("never calls the removed requireAdmin", () => {
    expect(offendingLines(/\brequireAdmin\b/)).toEqual([]);
  });

  it("never decides access by the legacy role column", () => {
    const files = FILES.filter((file) => !LEGACY_ROLE_ALLOW_LIST.has(file.name));
    expect(offendingLines(/\bRole\.(ADMIN|CUSTOMER)\b/, files)).toEqual([]);
    expect(offendingLines(/\.role\s*[!=]==/, files)).toEqual([]);
    expect(offendingLines(/\b(ADMIN|CUSTOMER)["']\s*[!=]==|[!=]==\s*["'](ADMIN|CUSTOMER)["']/, files)).toEqual([]);
  });

  it("never edits or removes an audit row", () => {
    expect(offendingLines(/\baccessEvent\.(update|updateMany|delete|deleteMany|upsert)\b/)).toEqual([]);
  });

  it("keeps deleting someone's appearance draft out of the admin barrel", () => {
    const barrel = FILES.find((file) => file.name === "src/server/admin/index.ts");
    expect(barrel?.text).toBeDefined();
    expect(barrel?.text).not.toMatch(/\bdeleteAppearanceDraft\b/);
  });

  it("sends no access field to the browser with the profile", () => {
    const fields = Object.keys(profileSelect);
    for (const field of ["disabledAt", "passwordChangeRequired", "staffMembership", "passwordHash"]) {
      expect(fields).not.toContain(field);
    }
  });

  // Every export of a "use server" module becomes a public endpoint, and a value that is not an async
  // function breaks the build only once something imports it: types are erased, so they are fine.
  it("exports only async functions and types from a \"use server\" file", () => {
    const serverFiles = FILES.filter(({ text }) => firstStatement(text) === "use server");
    expect(serverFiles.length).toBeGreaterThan(5);
    const offending = serverFiles.flatMap(({ name, text }) =>
      text.split(/\r?\n/).flatMap((line, index) =>
        /^export\b/.test(line) && !/^export\s+(async\s+function|type|interface)\b/.test(line)
          ? [`${name}:${index + 1}: ${line.trim()}`]
          : [],
      ),
    );
    expect(offending).toEqual([]);
  });
});
