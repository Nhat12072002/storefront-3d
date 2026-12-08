"use client";

import { AlertCircle, Check, Info, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, type FocusEvent } from "react";

import { IconButton } from "@/components/ui/icon-button";
import { ICON_PROPS } from "@/components/ui/icon";
import type { ToastRecord, ToastTone } from "@/components/ui/toast-store";
import { cn } from "@/lib/utils";

const TONE_ICONS: Record<ToastTone, typeof Check> = {
  neutral: Info,
  success: Check,
  error: AlertCircle,
};

const TONE_COLOURS: Record<ToastTone, string> = {
  neutral: "text-accent",
  success: "text-success",
  error: "text-error",
};

/** Calls `onElapsed` after `durationMs` of unpaused time. */
function useDismissTimer(durationMs: number, isPaused: boolean, onElapsed: () => void): void {
  const remainingRef = useRef(durationMs);
  const handleElapsed = useEffectEvent(onElapsed);

  useEffect(() => {
    if (isPaused) return;
    const startedAt = performance.now();
    const timer = window.setTimeout(() => handleElapsed(), remainingRef.current);
    return () => {
      window.clearTimeout(timer);
      remainingRef.current = Math.max(0, remainingRef.current - (performance.now() - startedAt));
    };
  }, [isPaused]);
}

export interface ToastCardProps {
  toast: ToastRecord;
  onDismiss: () => void;
}

/**
 * One notification on an ink panel. It leaves on its own after its duration; hovering or focusing it
 * pauses the clock, which a hairline at its foot draws down. Rendered by <Toaster>; call `toast()`.
 */
export function ToastCard({ toast, onDismiss }: ToastCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const isPaused = isHovered || isFocused;
  useDismissTimer(toast.durationMs, isPaused, onDismiss);
  const Icon = TONE_ICONS[toast.tone];

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false);
  };

  const handleAction = () => {
    toast.action?.onClick?.();
    onDismiss();
  };

  return (
    <div
      className="ground-ink relative flex items-start gap-3 overflow-hidden rounded-xs border border-line py-3 pr-1 pl-4"
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={handleBlur}
    >
      <Icon {...ICON_PROPS} className={cn("mt-3 size-4 shrink-0", TONE_COLOURS[toast.tone])} />
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-2">
        <p className="text-small font-medium text-fg">{toast.title}</p>
        {toast.description ? <p className="text-caption text-fg-muted">{toast.description}</p> : null}
        {toast.action?.href ? (
          <Link
            href={toast.action.href}
            onClick={handleAction}
            className="mt-1 inline-flex min-h-11 items-center self-start text-small font-medium text-accent underline decoration-current/35 underline-offset-[0.25em] hover:decoration-current"
          >
            {toast.action.label}
          </Link>
        ) : null}
        {toast.action && !toast.action.href ? (
          <button
            type="button"
            onClick={handleAction}
            className="mt-1 inline-flex min-h-11 items-center self-start text-small font-medium text-accent underline decoration-current/35 underline-offset-[0.25em] hover:decoration-current"
          >
            {toast.action.label}
          </button>
        ) : null}
      </div>
      <IconButton label="Dismiss notification" icon={<X {...ICON_PROPS} className="size-4" />} onClick={onDismiss} />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-px origin-left bg-accent-line motion-reduce:hidden"
        style={{
          animation: `toast-timer ${toast.durationMs}ms linear forwards`,
          animationPlayState: isPaused ? "paused" : "running",
        }}
      />
    </div>
  );
}
