import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  AUDIT_ACTION_GROUPS,
  AUDIT_ACTION_LABELS,
  auditEventFacts,
  formatAuditDate,
  formatAuditDay,
  formatAuditTime,
  formatRelativeTime,
  permissionLabel,
} from "@/components/admin/audit/audit-format";
import { ACCESS_EVENT_ACTIONS, parseAccessEvent, type AccessEventRecord } from "@/domain/access";
import {
  AUDIT_DATE_ORDER_MESSAGE,
  AUDIT_FILTER_ACTIONS,
  AUDIT_LIST,
  AUDIT_PAGE_SIZE,
  auditDateBounds,
  auditDateRangeError,
} from "@/lib/validation/admin/audit";

/**
 * The audit log's pure parts: the URL state of the list (filters, dates, the one page size), how a
 * row's details expand into facts and permission chips, and the log's dates. Then the promises the
 * page makes by its shape: no export, and nothing that could write an event.
 */

function record(action: string, details: unknown): AccessEventRecord {
  const parsed = parseAccessEvent(action, details);
  if (!parsed) throw new Error(`The test's ${action} details do not parse.`);
  return parsed;
}

describe("the audit list's URL", () => {
  it("defaults to every event, newest first, 50 to a page", () => {
    const query = AUDIT_LIST.parse({});
    expect(query).toEqual({ page: 1, perPage: AUDIT_PAGE_SIZE, sort: "when", dir: "desc", q: "", filters: {} });
    expect(AUDIT_PAGE_SIZE).toBe(50);
    expect(AUDIT_LIST.href(query)).toBe("/admin/audit");
  });

  it("reads each filter, and links back to the same state", () => {
    const raw = {
      q: "  Lan   Tran ",
      action: "user.role_changed",
      outcome: "refused",
      target: "accounts",
      from: "2026-12-01",
      to: "2026-12-14",
      page: "2",
    };
    const query = AUDIT_LIST.parse(raw);
    expect(query.q).toBe("Lan Tran");
    expect(query.page).toBe(2);
    expect(query.filters).toEqual({
      action: "user.role_changed",
      outcome: "refused",
      target: "accounts",
      from: "2026-12-01",
      to: "2026-12-14",
    });
    expect(AUDIT_LIST.parse(Object.fromEntries(new URL(AUDIT_LIST.href(query), "http://x").searchParams))).toEqual(query);
  });

  it("ignores values it does not know instead of failing, and keeps to one page size", () => {
    const query = AUDIT_LIST.parse({
      action: "access.refused",
      outcome: "maybe",
      target: "users",
      from: "2026-02-30",
      to: "14/12/2026",
      per: "25",
      sort: "actor",
    });
    expect(query.filters).toEqual({});
    expect(query.perPage).toBe(AUDIT_PAGE_SIZE);
    expect(query.sort).toBe("when");
  });

  it("offers every action but the refusal, which the outcome filter finds", () => {
    expect(AUDIT_FILTER_ACTIONS).not.toContain("access.refused");
    expect([...AUDIT_FILTER_ACTIONS, "access.refused"].sort()).toEqual([...ACCESS_EVENT_ACTIONS].sort());
  });
});

describe("the audit list's dates", () => {
  it("refuse a range the wrong way round, in the admin's words", () => {
    expect(auditDateRangeError({ from: "2026-12-14", to: "2026-12-01" })).toBe(AUDIT_DATE_ORDER_MESSAGE);
    expect(AUDIT_DATE_ORDER_MESSAGE).toBe("Choose a “To” date on or after the “From” date");
  });

  it("take one day, an open end, or none", () => {
    expect(auditDateRangeError({ from: "2026-12-14", to: "2026-12-14" })).toBeNull();
    expect(auditDateRangeError({ from: "2026-12-14" })).toBeNull();
    expect(auditDateRangeError({ to: "2026-12-14" })).toBeNull();
    expect(auditDateRangeError({})).toBeNull();
  });

  it("cover whole UTC days, from the first instant of 'from' to the last of 'to'", () => {
    expect(auditDateBounds({ from: "2026-12-01", to: "2026-12-14" })).toEqual({
      gte: new Date("2026-12-01T00:00:00.000Z"),
      lte: new Date("2026-12-14T23:59:59.999Z"),
    });
    expect(auditDateBounds({ to: "2026-12-14" })).toEqual({ gte: undefined, lte: new Date("2026-12-14T23:59:59.999Z") });
    expect(auditDateBounds({})).toBeUndefined();
  });
});

describe("the action filter's groups", () => {
  it("hold every filterable action exactly once, each with a name of its own", () => {
    const grouped = AUDIT_ACTION_GROUPS.flatMap((group) => group.actions);
    expect([...grouped].sort()).toEqual([...AUDIT_FILTER_ACTIONS].sort());
    expect(new Set(grouped).size).toBe(grouped.length);
    const labels = Object.values(AUDIT_ACTION_LABELS);
    expect(new Set(labels).size).toBe(labels.length);
    expect(Object.keys(AUDIT_ACTION_LABELS).sort()).toEqual([...ACCESS_EVENT_ACTIONS].sort());
  });
});

describe("a row's details", () => {
  it("show a role edit's gains and losses, its rename and what it reached", () => {
    const details = auditEventFacts(
      record("role.updated", {
        name: { from: "Support", to: "Care" },
        descriptionChanged: true,
        added: ["orders.refund"],
        removed: ["reviews.moderate"],
        version: 4,
        members: 3,
      }),
    );
    expect(details).toEqual({
      facts: [
        { term: "Renamed", description: "Support to Care" },
        { term: "Description", description: "Changed" },
        { term: "Members at the time", description: "3" },
        { term: "Version", description: "4" },
      ],
      added: ["orders.refund"],
      removed: ["reviews.moderate"],
    });
  });

  it("show a new role's keys as gained and a deleted role's as lost", () => {
    expect(auditEventFacts(record("role.created", { permissions: ["orders.view"], fromRoleId: "role-support" }))).toEqual({
      facts: [{ term: "Started as", description: "A copy of another role" }],
      added: ["orders.view"],
      removed: [],
    });
    expect(auditEventFacts(record("role.deleted", { permissions: ["orders.view"] }))).toEqual({
      facts: [],
      added: [],
      removed: ["orders.view"],
    });
  });

  it("name both roles of a role change, or that there was none", () => {
    const details = auditEventFacts(
      record("user.role_changed", { from: null, to: { id: "role-manager", name: "Manager" }, sessionsEnded: 2, via: "admin" }),
    );
    expect(details.facts).toEqual([
      { term: "From", description: "No staff role" },
      { term: "To", description: "Manager" },
      { term: "Sessions ended", description: "2" },
      { term: "Made in", description: "The admin" },
    ]);
    const migrated = auditEventFacts(record("user.role_changed", { from: null, to: { id: "role-owner", name: "Owner" }, via: "migration" }));
    expect(migrated.facts.map((item) => item.term)).toEqual(["From", "To", "Made in"]);
  });

  it("name what a refusal attempted, an export's filters, and nothing for an event without details", () => {
    expect(
      auditEventFacts(record("access.refused", { attempted: "user.role_changed", reason: "role_above_you", roleName: "Admin" })).facts,
    ).toEqual([
      { term: "Attempted", description: "Account role changed" },
      { term: "Role", description: "Admin" },
    ]);
    expect(auditEventFacts(record("data.exported", { kind: "newsletter", rows: 1204, filters: { status: "subscribed" } })).facts).toEqual([
      { term: "Rows", description: "1,204" },
      { term: "Filters", description: "status: subscribed" },
    ]);
    expect(auditEventFacts(record("data.exported", { kind: "newsletter", rows: 0, filters: {} })).facts[1]).toEqual({
      term: "Filters",
      description: "None: every subscriber",
    });
    expect(auditEventFacts(record("user.enabled", {}))).toEqual({ facts: [], added: [], removed: [] });
  });

  it("say which role a new account got, if any, and how its password was set", () => {
    const facts = auditEventFacts(record("user.created", { roleId: null, roleName: null, passwordMode: "generate" })).facts;
    expect(facts).toEqual([
      { term: "Role", description: "No staff role (a customer)" },
      { term: "Password", description: "Generated" },
    ]);
  });

  it("print a key by its label, and a key the catalogue no longer holds as recorded", () => {
    expect(permissionLabel("orders.view")).toBe("See orders");
    expect(permissionLabel("orders.teleport")).toBe("orders.teleport");
  });
});

describe("the log's dates", () => {
  const now = new Date("2026-12-14T12:00:00.000Z");
  const before = (milliseconds: number) => new Date(now.getTime() - milliseconds).toISOString();
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  it("print the moment absolutely, to the second, in UTC", () => {
    expect(formatAuditDate("2026-12-14T21:50:07.000Z")).toBe("Dec 14, 2026");
    expect(formatAuditTime("2026-12-14T21:50:07.000Z")).toBe("21:50:07 UTC");
    expect(formatAuditDay("2026-12-01")).toBe("Dec 1, 2026");
  });

  it("say how long ago it was in whole units, rounded toward now", () => {
    expect(formatRelativeTime(before(20 * 1000), now)).toBe("just now");
    expect(formatRelativeTime(before(5 * MINUTE), now)).toBe("5 minutes ago");
    expect(formatRelativeTime(before(90 * MINUTE), now)).toBe("1 hour ago");
    expect(formatRelativeTime(before(DAY + HOUR), now)).toBe("yesterday");
    expect(formatRelativeTime(before(3 * DAY), now)).toBe("3 days ago");
    expect(formatRelativeTime(before(15 * DAY), now)).toBe("2 weeks ago");
    expect(formatRelativeTime(before(70 * DAY), now)).toBe("2 months ago");
    expect(formatRelativeTime(before(800 * DAY), now)).toBe("2 years ago");
    expect(formatRelativeTime(new Date(now.getTime() + 2 * HOUR).toISOString(), now)).toBe("in 2 hours");
  });
});

describe("the audit log's shape", () => {
  const filesUnder = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? filesUnder(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
    );

  it("has a page and nothing else: there is no export", () => {
    const files = filesUnder(path.resolve("src/app/(admin)/admin/audit")).map((file) => path.basename(file));
    expect(files).toEqual(["page.tsx"]);
  });

  it("offers no way to write: no action, and its reads never create, change or delete an event", () => {
    const sources = [
      ...filesUnder(path.resolve("src/components/admin/audit")),
      path.resolve("src/server/admin/access/audit-read.ts"),
      path.resolve("src/app/(admin)/admin/audit/page.tsx"),
    ].map((file) => ({ file, text: readFileSync(file, "utf8") }));
    for (const { file, text } of sources) {
      expect(text, file).not.toMatch(/@\/actions\//);
      expect(text, file).not.toMatch(/"use server"/);
      expect(text, file).not.toMatch(/accessEvent\.(create|update|upsert|delete)/);
    }
  });
});
