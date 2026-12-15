/**
 * Guard rows for an admin area's suite: every action, service, read and route of the area is tried
 * signed out, as a customer, as staff holding every key but what it needs (everythingBut, the strong
 * check: a guard on the wrong key, or on "is staff" only, lets it through), and as staff holding
 * exactly what it needs. A refused try changes nothing; exactly enough gets past the guard.
 *
 * Call `describeGuardRows` inside the area's describe, with next/headers wired to ./request-context
 * and `destroyStaff()` (./staff) in the file's afterAll.
 */
import { isValidElement, type ReactElement } from "react";
import { beforeAll, describe, expect, it } from "vitest";

import type { PermissionRequirement } from "@/types/access";

import { cacheCalls, resetCacheCalls } from "../../stubs/next-cache";
import { asAccount, createStaff, everythingBut, exactly, expectForbidden, expectNotFoundDigest, type StaffFixture } from "./staff";

/**
 * - action: a Server Action. Refused staff get FORBIDDEN and a refresh of the page, no tag expiry.
 * - service: a write service. Refused staff get FORBIDDEN, returned as the action would pass it on.
 * - read: a render service or page component. Refused staff get not found, as a customer does.
 * - route: a route handler. Everyone refused gets its bare 404.
 */
export type GuardKind = "action" | "service" | "read" | "route";

export interface GuardRow {
  /** The export's name, or the route ("GET /admin/newsletter/export"). */
  name: string;
  kind: GuardKind;
  needs: PermissionRequirement;
  /** The call, on a real target made for the row, so a refusal that leaked would show in `state`. */
  run: () => Promise<unknown>;
  /** The call for the allowed try, when `run` would end in something other than an answer (a redirect). */
  allowedRun?: () => Promise<unknown>;
  /** What the call would change, read before and after the refused try: it must read the same. */
  state?: () => Promise<unknown>;
}

const SIGN_IN_REDIRECT = /^NEXT_REDIRECT;(push|replace);\/account\/sign-in/;

async function expectRouteNotFound(response: Promise<unknown>): Promise<void> {
  expect(((await response) as Response).status).toBe(404);
}

/** Registers the four guard checks for each row, each row with its own two staff accounts. */
export function describeGuardRows(rows: readonly GuardRow[], customer: () => { id: string }): void {
  describe.each(rows)("$name", (row) => {
    let refusedStaff: StaffFixture;
    let allowedStaff: StaffFixture;

    beforeAll(async () => {
      refusedStaff = await createStaff(everythingBut(row.needs));
      allowedStaff = await createStaff(exactly(row.needs));
    });

    it("sends a signed-out visitor to sign in", async () => {
      const attempt = asAccount(null, row.run);
      if (row.kind === "route") await expectRouteNotFound(attempt);
      else await expect(attempt).rejects.toMatchObject({ digest: expect.stringMatching(SIGN_IN_REDIRECT) });
    });

    it("answers 404 to a customer", async () => {
      const attempt = asAccount(customer(), row.run);
      if (row.kind === "route") await expectRouteNotFound(attempt);
      else await expectNotFoundDigest(attempt);
    });

    it("refuses staff with everything but what it needs, and changes nothing", async () => {
      const before = await row.state?.();
      resetCacheCalls();
      const attempt = asAccount(refusedStaff, row.run);
      if (row.kind === "read") await expectNotFoundDigest(attempt);
      else if (row.kind === "route") await expectRouteNotFound(attempt);
      else expectForbidden((await attempt) as Parameters<typeof expectForbidden>[0]);

      if (row.kind === "action") {
        // The page re-renders without the control the role lacks; nothing it would have expired is.
        expect(cacheCalls.some((call) => call.fn === "refresh")).toBe(true);
        expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
      }
      expect(await row.state?.()).toEqual(before);
    });

    it("lets staff with exactly what it needs past the guard", async () => {
      const attempt = asAccount(allowedStaff, row.allowedRun ?? row.run);
      if (row.kind === "route") {
        expect(((await attempt) as Response).status).toBe(200);
        return;
      }
      const result = await attempt;
      if (row.kind === "read") return;
      expect(result).not.toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
      expect((result as { message?: string }).message ?? "").not.toMatch(/^Your role, /);
    });
  });
}

type TreeElement = ReactElement<Record<string, unknown>>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

/**
 * Walk a rendered Server Component's tree as it comes back from calling the component: elements, the
 * arrays and plain objects in their props (header actions, a definition list's items) included. The
 * components inside are not called, so the tree shows what the page decided to render and with what.
 */
function walkTree(tree: unknown, onElement: (element: TreeElement) => void, onText?: (text: string) => void): void {
  const visit = (node: unknown): void => {
    if (typeof node === "string") onText?.(node);
    else if (Array.isArray(node)) node.forEach(visit);
    else if (isValidElement<Record<string, unknown>>(node)) {
      onElement(node);
      Object.values(node.props).forEach(visit);
    } else if (isPlainObject(node)) Object.values(node).forEach(visit);
  };
  visit(tree);
}

/** Every string in the tree: the words it would print. */
export function textsOf(tree: unknown): string[] {
  const found: string[] = [];
  walkTree(tree, () => undefined, (text) => found.push(text));
  return found;
}

/** Every element of `type` (a component) in the tree. */
export function findElements(tree: unknown, type: unknown): TreeElement[] {
  const found: TreeElement[] = [];
  walkTree(tree, (element) => {
    if (element.type === type) found.push(element);
  });
  return found;
}

/** Every element whose props pass `test`: for a component the module does not export. */
export function findElementsWhere(tree: unknown, test: (props: Record<string, unknown>) => boolean): TreeElement[] {
  const found: TreeElement[] = [];
  walkTree(tree, (element) => {
    if (test(element.props)) found.push(element);
  });
  return found;
}
