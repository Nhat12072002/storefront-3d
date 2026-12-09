import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/dashboard/account-heading";
import { AccountSettings, AccountSettingsSkeleton } from "@/components/account/dashboard/account-settings";
import { PageTransition } from "@/components/motion/page-transition";
import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/account";
import { getAccountProfile, getAccountSecurity } from "@/server/account";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: true },
};

const LIMITS = {
  nameMaxLength: NAME_MAX_LENGTH,
  passwordMinLength: PASSWORD_MIN_LENGTH,
  passwordMaxLength: PASSWORD_MAX_LENGTH,
};

/** Reads the profile and the sign-in facts (request data) under the page's Suspense. */
async function SettingsContent() {
  const [profile, security] = await Promise.all([getAccountProfile(), getAccountSecurity()]);
  return <AccountSettings profile={profile} security={security} limits={LIMITS} />;
}

/** Profile, password and the devices signed in. */
export default function AccountSettingsPage() {
  return (
    <PageTransition>
      <AccountHeading title="Settings" />
      <p className="mt-6 max-w-[44ch] text-lead text-fg-muted md:mt-8">
        Your details, your password and where the account is signed in.
      </p>
      <div className="mt-12 md:mt-16">
        <Suspense fallback={<AccountSettingsSkeleton />}>
          <SettingsContent />
        </Suspense>
      </div>
    </PageTransition>
  );
}
