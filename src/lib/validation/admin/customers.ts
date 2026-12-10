/**
 * The admin's customers area: the URL state of the customer list and the id the sign-out action
 * takes. Pure, so the page, the filter bar, the action and the service parse the same way.
 */
import { z } from "zod";

import { defineAdminList } from "@/components/admin/kit/list-query";
import { routes } from "@/config/routes";
import { Role } from "@/generated/prisma/enums";
import { isValidEntityId } from "@/lib/validation/review";

/** Values of the yes-or-no filters (newsletter opt-in, has ordered). */
export const YES_NO_VALUES = ["yes", "no"] as const;
export type YesNo = (typeof YES_NO_VALUES)[number];

/**
 * Everyone with an account, newest first. Orders, spend and last order are aggregated per row in the
 * database (src/server/admin/customers.ts), so every sort runs there too.
 */
export const CUSTOMER_LIST = defineAdminList({
  path: routes.adminCustomers(),
  sorts: { joined: "desc", orders: "desc", spend: "desc", lastOrder: "desc" },
  defaultSort: "joined",
  filters: {
    role: z.enum(Role),
    newsletter: z.enum(YES_NO_VALUES),
    ordered: z.enum(YES_NO_VALUES),
  },
});
export type CustomerListQuery = ReturnType<typeof CUSTOMER_LIST.parse>;
export type CustomerSort = CustomerListQuery["sort"];

/** A user id from a client: the shape of a cuid, so junk never reaches a query. */
export const customerIdSchema = z.string().trim().refine(isValidEntityId, "This customer does not exist.");
