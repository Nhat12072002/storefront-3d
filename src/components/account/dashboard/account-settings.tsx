import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import type { AccountProfileDTO, AccountSecurityDTO } from "@/types/account";

import { DevicesPanel } from "./devices-panel";
import { FreshOnReturn } from "./fresh-on-return";
import { PasswordDueNotice } from "./password-due-notice";
import { PasswordForm } from "./password-form";
import { ProfileForm } from "./profile-form";
import { SheetSection } from "./sheet-section";

const SECTION_COUNT = 3;

export interface AccountSettingsProps {
  profile: AccountProfileDTO;
  security: AccountSecurityDTO;
  /** Limits of the account schemas, read on the server. */
  limits: { nameMaxLength: number; passwordMinLength: number; passwordMaxLength: number };
  /** Opened with `?password=required`: focus moves to the notice that asks for a new password. */
  isPasswordRequested?: boolean;
}

/**
 * The three parts of the settings sheet: profile, password, and the devices signed in. While the
 * current password was set by staff, a notice above the password form asks for a new one.
 */
export function AccountSettings({ profile, security, limits, isPasswordRequested = false }: AccountSettingsProps) {
  return (
    <FreshOnReturn>
      <div className="flex flex-col gap-16 md:gap-20">
        <SheetSection
          index={1}
          id="settings-profile"
          title="Profile"
          description="Your name on orders and receipts, and how the carrier can reach you."
        >
          <ProfileForm profile={profile} nameMaxLength={limits.nameMaxLength} />
        </SheetSection>
        <SheetSection
          index={2}
          id="settings-password"
          title="Password"
          description="Changing it signs you out everywhere else; this browser stays signed in."
        >
          {security.passwordChangeRequired ? (
            <PasswordDueNotice shouldFocus={isPasswordRequested} className="mb-8" />
          ) : null}
          <PasswordForm
            email={profile.email}
            minLength={limits.passwordMinLength}
            maxLength={limits.passwordMaxLength}
          />
        </SheetSection>
        <SheetSection
          index={3}
          id="settings-devices"
          title="Devices"
          description="Where the account is signed in right now."
        >
          <DevicesPanel security={security} />
        </SheetSection>
      </div>
    </FreshOnReturn>
  );
}

/** Three sections in the shape of the forms while the settings stream in. */
export function AccountSettingsSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-16 md:gap-20">
      <VisuallyHidden>Loading your settings</VisuallyHidden>
      {Array.from({ length: SECTION_COUNT }, (_, index) => (
        <div key={index} className="grid gap-x-gutter gap-y-8 border-t border-line pt-6 md:pt-8 lg:grid-cols-9">
          <div className="flex flex-col gap-3 lg:col-span-3">
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-4 w-48" />
          </div>
          <div className="flex flex-col gap-6 lg:col-span-6">
            <Skeleton className="h-13 w-full" />
            <Skeleton className="h-13 w-full" />
            <Skeleton className="h-13 w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}
