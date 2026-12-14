/**
 * How the users area words an account: its status, its role, and when it was last seen. Pure, so the
 * server lists, the client dialogs and the tests read the same words.
 */
import type { StatusTone } from "@/components/admin/kit/status-badge";
import type { AccountStatus, StaffRoleRef } from "@/types/access";

export const ACCOUNT_STATUS_LABELS: Readonly<Record<AccountStatus, string>> = {
  active: "Active",
  disabled: "Disabled",
  password_due: "New password due",
};

export const ACCOUNT_STATUS_TONES: Readonly<Record<AccountStatus, StatusTone>> = {
  active: "positive",
  disabled: "error",
  password_due: "warning",
};

/** What the password row of the sheet says. */
export function passwordStateLabel(passwordChangeRequired: boolean): string {
  return passwordChangeRequired ? "Must be changed at next sign-in" : "Set by the holder";
}

/** "Customer" or the role's name. */
export function roleLabel(role: StaffRoleRef | null): string {
  return role ? role.name : "Customer";
}

/** "Lan Tran". */
export function accountName(account: { firstName: string; lastName: string }): string {
  return `${account.firstName} ${account.lastName}`.trim();
}

const DAY_MS = 24 * 60 * 60 * 1000;
const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** Whole calendar-free days between two instants, rounded down: 23 hours ago is "today". */
function daysBetween(earlier: Date, later: Date): number {
  return Math.max(0, Math.floor((later.getTime() - earlier.getTime()) / DAY_MS));
}

/**
 * "Today", "Yesterday", "3 days ago", "2 weeks ago", "5 months ago", "2 years ago": how long ago, as
 * the list's "Last sign-in" reads it. Coarse on purpose: the exact time is in the cell's title.
 */
export function relativeDaysAgo(iso: string, now: Date): string {
  const days = daysBetween(new Date(iso), now);
  if (days === 0) return "Today";
  if (days < 7) return capitalize(RELATIVE.format(-days, "day"));
  if (days < 30) return capitalize(RELATIVE.format(-Math.floor(days / 7), "week"));
  if (days < 365) return capitalize(RELATIVE.format(-Math.floor(days / 30), "month"));
  return capitalize(RELATIVE.format(-Math.floor(days / 365), "year"));
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The first few labels of a list of permissions and how many more: "See orders, Fulfil orders and 3
 * more". A role change can move dozens of keys; the dialog names the first ones, money and access first.
 */
export function summarizeLabels(labels: readonly string[], shown = 4): string {
  if (labels.length <= shown) return joinLabels(labels);
  return `${labels.slice(0, shown).join(", ")} and ${labels.length - shown} more`;
}

function joinLabels(labels: readonly string[]): string {
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}
