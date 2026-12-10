"use client";

import { useTransition } from "react";

import { signOutOtherDevicesAction } from "@/actions/account";
import { formatOrderDateTime } from "@/components/orders/format";
import { Button } from "@/components/ui/button";
import { SpecList } from "@/components/ui/spec-list";
import { toast } from "@/components/ui/toast-store";
import { padFigure } from "@/lib/utils";
import type { AccountSecurityDTO } from "@/types/account";

import { SignOutButton } from "./sign-out-button";

const FAILED_TITLE = "Could not sign the other devices out";
const OFFLINE_MESSAGE = "Check your connection and try again.";

function deviceCount(count: number): string {
  return count === 1 ? `${padFigure(count)}, this one` : `${padFigure(count)}, this one included`;
}

/**
 * Where the account is signed in: how many sessions are open and when it last signed in, the way
 * to end every session but this one (signOutOtherDevicesAction), and to sign out here. The figures
 * re-render on the server after the action.
 */
export function DevicesPanel({ security }: { security: AccountSecurityDTO }) {
  const [isPending, startTransition] = useTransition();
  const hasOtherDevices = security.activeSessionCount > 1;

  const signOutOthers = () => {
    if (isPending) return;
    startTransition(async () => {
      try {
        const result = await signOutOtherDevicesAction();
        if (result.ok) toast({ tone: "success", title: result.message ?? "Every other device is signed out." });
        else toast({ tone: "error", title: FAILED_TITLE, description: result.error.message });
      } catch {
        toast({ tone: "error", title: FAILED_TITLE, description: OFFLINE_MESSAGE });
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <SpecList
        className="border-b border-line"
        items={[
          { term: "Devices signed in", value: deviceCount(security.activeSessionCount) },
          {
            term: "Last sign-in",
            value: security.lastSignInAt ? (
              <time dateTime={security.lastSignInAt}>{formatOrderDateTime(security.lastSignInAt)}</time>
            ) : (
              "Not recorded"
            ),
          },
        ]}
      />
      <p className="max-w-[52ch] text-small text-fg-muted">
        {hasOtherDevices
          ? "Signed in somewhere you no longer use, or on a shared computer? End every session except this one."
          : "Only this browser is signed in. Changing your password also signs every other device out."}
      </p>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <Button variant="secondary" isLoading={isPending} disabled={!hasOtherDevices} onClick={signOutOthers}>
          Sign out other devices
        </Button>
        <SignOutButton label="Sign out on this device" />
      </div>
    </div>
  );
}
