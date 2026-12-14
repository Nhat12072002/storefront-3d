import { refresh } from "next/cache";

import type { ActionError, FormState } from "@/types/action";

/*
 * What an admin action answers when `authorize` refuses it. A plain module, not a "use server" file:
 * those may export only async functions, and these are called inside actions, never from a form.
 *
 * Both re-render the page the action came from (refresh reruns the route's dynamic work), so a control
 * the role has lost since the page loaded disappears as the refusal shows. No client-side refresh is
 * needed on top. Call them only from a Server Action: refresh works nowhere else.
 */

type Refusal = { ok: false; error: ActionError };

/** For an action that returns an `ActionResult`: the refusal, unchanged. */
export function refused(result: Refusal): Refusal {
  refresh();
  return result;
}

/** For an action that drives a form (`useActionState`): the refusal as the form's error state. */
export function refusedForm<TData = undefined>(result: Refusal): FormState<TData> {
  refresh();
  return { status: "error", message: result.error.message, fieldErrors: result.error.fieldErrors };
}
