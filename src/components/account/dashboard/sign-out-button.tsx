"use client";

import { LogOut } from "lucide-react";
import { useState, useTransition } from "react";

import { signOutAction } from "@/actions/auth";
import { SIGNED_OUT_STORAGE_KEY } from "@/components/account/reload-on-restore";
import { ICON_PROPS } from "@/components/ui/icon";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast-store";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

const FAILED_TITLE = "Could not sign you out";
const OFFLINE_MESSAGE = "Check your connection and try again.";

/** A new value every time, so every other tab gets a `storage` event. Storage may be blocked. */
function tellOtherTabs(): void {
  try {
    window.localStorage.setItem(SIGNED_OUT_STORAGE_KEY, String(Date.now()));
  } catch {
    // Without storage the other tabs keep what they show until they are reloaded.
  }
}

export interface SignOutButtonProps {
  /** Visible label; "Sign out" by default. */
  label?: string;
  className?: string;
}

/**
 * Ends this browser's session, then loads the home page afresh (as signOutAction asks), so no
 * account screen stays mounted in the background on a shared computer. The home page replaces the
 * account page in the history, so Back cannot return to it. The other tabs of this browser are told
 * through localStorage, and those that showed the account reload (ReloadOnRestore). The spinner stays
 * until the new page takes over.
 */
export function SignOutButton({ label = "Sign out", className }: SignOutButtonProps) {
  const [isPending, startTransition] = useTransition();
  const [isLeaving, setIsLeaving] = useState(false);
  const isBusy = isPending || isLeaving;

  const signOut = () => {
    if (isBusy) return;
    startTransition(async () => {
      try {
        const result = await signOutAction();
        if (!result.ok) {
          toast({ tone: "error", title: FAILED_TITLE, description: result.error.message });
          return;
        }
        setIsLeaving(true);
        tellOtherTabs();
        window.location.replace(routes.home());
      } catch {
        toast({ tone: "error", title: FAILED_TITLE, description: OFFLINE_MESSAGE });
      }
    });
  };

  return (
    <button
      type="button"
      onClick={signOut}
      aria-busy={isBusy || undefined}
      aria-disabled={isBusy || undefined}
      className={cn(
        "inline-flex min-h-11 items-center gap-2.5 text-small font-medium whitespace-nowrap text-fg-muted transition-colors duration-base hover:text-fg aria-disabled:cursor-wait",
        className,
      )}
    >
      {isBusy ? <Spinner /> : <LogOut {...ICON_PROPS} className="size-4" />}
      <span>{isBusy ? "Signing out" : label}</span>
    </button>
  );
}
