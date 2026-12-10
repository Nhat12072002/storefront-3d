/**
 * How the customer pages word an account: names, roles, review states and the devices behind
 * sessions. Pure, safe on the server and the client.
 */
import type { StatusTone } from "@/components/admin/kit";
import { Role, ReviewStatus } from "@/generated/prisma/enums";

export function customerName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`;
}

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  [Role.CUSTOMER]: "Customer",
  [Role.ADMIN]: "Admin",
};

/** Staff stand out in blueprint; customers are the quiet default. */
export const ROLE_TONES: Readonly<Record<Role, StatusTone>> = {
  [Role.CUSTOMER]: "neutral",
  [Role.ADMIN]: "accent",
};

/** The words and tones of the review moderation list, so a review reads the same on both pages. */
export const REVIEW_STATUS_WORDS: Readonly<Record<ReviewStatus, { label: string; tone: StatusTone }>> = {
  [ReviewStatus.PENDING]: { label: "Pending", tone: "warning" },
  [ReviewStatus.PUBLISHED]: { label: "Published", tone: "positive" },
  [ReviewStatus.REJECTED]: { label: "Rejected", tone: "neutral" },
};

/** First match wins: Edge and Opera also announce Chrome, and Chrome also announces Safari. */
const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/HeadlessChrome\//, "Headless Chrome"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

/** iPhones and iPads announce "like Mac OS X", so iOS is looked for before macOS. */
const SYSTEMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/iPhone|iPad|iPod/, "iOS"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/CrOS/, "ChromeOS"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Linux/, "Linux"],
];

function firstMatch(text: string, patterns: ReadonlyArray<readonly [RegExp, string]>): string | null {
  return patterns.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

/**
 * "Chrome on Windows": the browser and system a session's user agent names. A hint, not proof: the
 * header is whatever the device sent.
 */
export function describeDevice(userAgent: string | null): string {
  if (!userAgent) return "Device not recorded";
  const browser = firstMatch(userAgent, BROWSERS);
  const system = firstMatch(userAgent, SYSTEMS);
  if (browser && system) return `${browser} on ${system}`;
  return browser ?? system ?? "Unrecognised device";
}
