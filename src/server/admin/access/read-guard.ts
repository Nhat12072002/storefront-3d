import "server-only";

import { io } from "next/cache";

import { requirePermission } from "@/lib/auth";
import type { AccessRequirement, StaffSession } from "@/types/access";

/**
 * A render read's first lines (spec 4.3): the staff member, refused as not found without
 * `requirement` (the answer the page gives), then request time, so the read stays out of the
 * prerender (the SQLite driver is synchronous). Every admin read service starts here.
 */
export async function beginRead(requirement: AccessRequirement): Promise<StaffSession> {
  const staff = await requirePermission(requirement);
  await io();
  return staff;
}
