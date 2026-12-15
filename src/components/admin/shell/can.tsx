import "server-only";

import type { ReactNode } from "react";

import { can } from "@/domain/access/can";
import { getCurrentStaff } from "@/lib/auth";
import type { AccessRequirement } from "@/types/access";

export interface CanProps {
  permission: AccessRequirement;
  children: ReactNode;
}

/**
 * Its children for staff who meet `permission`, nothing for anyone else: a header action ("New
 * coupon") or a link into another area. It reads the session, so render it under
 * `<Suspense fallback={null}>`: the static shell then holds no control that depends on the role. It
 * hides, never refuses: the page around it stays for everyone who may open it, and the action behind
 * the control checks again on its own.
 */
export async function Can({ permission, children }: CanProps) {
  const staff = await getCurrentStaff();
  return can(staff?.access ?? null, permission) ? children : null;
}
