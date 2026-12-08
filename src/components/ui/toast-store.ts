/**
 * Toasts and screen-reader announcements. Call `toast()` or `announce()` from client code (event
 * handlers, after a Server Action returned); <Toaster> in the root providers renders both.
 *
 * Announcements go through two live regions that exist from the first paint, because screen readers
 * ignore live regions that are inserted together with their text.
 */

export type ToastTone = "neutral" | "success" | "error";
export type Politeness = "polite" | "assertive";

export interface ToastAction {
  label: string;
  /** Internal link (build it with routes.*). */
  href?: string;
  onClick?: () => void;
}

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  action?: ToastAction;
  /** Visible time before it leaves on its own; paused while hovered or focused. */
  durationMs?: number;
}

export interface ToastRecord {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
  action?: ToastAction;
  durationMs: number;
}

export interface Announcements {
  polite: string;
  assertive: string;
}

const DEFAULT_DURATION_MS = 5000;
const ERROR_DURATION_MS = 8000;
const MAX_VISIBLE_TOASTS = 3;
/** Clearing first and writing a moment later makes screen readers repeat an identical message. */
const ANNOUNCE_DELAY_MS = 60;

type Listener = () => void;

let toasts: readonly ToastRecord[] = [];
let announcements: Announcements = { polite: "", assertive: "" };
let nextToastNumber = 0;
const listeners = new Set<Listener>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeToToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToasts(): readonly ToastRecord[] {
  return toasts;
}

export function getAnnouncements(): Announcements {
  return announcements;
}

const EMPTY_TOASTS: readonly ToastRecord[] = [];
const EMPTY_ANNOUNCEMENTS: Announcements = { polite: "", assertive: "" };

/** Server snapshots for useSyncExternalStore: nothing is queued during server rendering. */
export function getServerToasts(): readonly ToastRecord[] {
  return EMPTY_TOASTS;
}

export function getServerAnnouncements(): Announcements {
  return EMPTY_ANNOUNCEMENTS;
}

/** Reads a message to screen-reader users without showing anything. */
export function announce(message: string, politeness: Politeness = "polite"): void {
  announcements = { ...announcements, [politeness]: "" };
  emit();
  window.setTimeout(() => {
    announcements = { ...announcements, [politeness]: message };
    emit();
  }, ANNOUNCE_DELAY_MS);
}

/** Shows a toast and announces it. Returns its id (for `dismissToast`). */
export function toast(options: ToastOptions): string {
  nextToastNumber += 1;
  const tone = options.tone ?? "neutral";
  const record: ToastRecord = {
    id: `toast-${nextToastNumber}`,
    title: options.title,
    description: options.description,
    tone,
    action: options.action,
    durationMs: options.durationMs ?? (tone === "error" ? ERROR_DURATION_MS : DEFAULT_DURATION_MS),
  };
  toasts = [...toasts, record].slice(-MAX_VISIBLE_TOASTS);
  emit();
  const spoken = record.description ? `${record.title}. ${record.description}` : record.title;
  announce(spoken, tone === "error" ? "assertive" : "polite");
  return record.id;
}

export function dismissToast(id: string): void {
  toasts = toasts.filter((record) => record.id !== id);
  emit();
}
