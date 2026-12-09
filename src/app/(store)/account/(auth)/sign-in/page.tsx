import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthSheet } from "@/components/account/auth-sheet";
import { FormNotice } from "@/components/account/form-notice";
import { SignInForm } from "@/components/account/sign-in-form";
import { PageTransition } from "@/components/motion/page-transition";
import { PASSWORD_RESET_NOTICE } from "@/lib/auth/redirect";

import { AuthSwitchLink, NextPathField, RedirectWhenSignedIn, firstParam } from "../_components/next-path";
import { AUTH_SHEETS } from "../_components/sheets";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: true },
};

type SignInPageProps = PageProps<"/account/sign-in">;

/** After a password reset the sign-in page opens with `?reset=success` and says so. */
async function PasswordResetNotice({ searchParams }: Pick<SignInPageProps, "searchParams">) {
  const flag = firstParam((await searchParams)[PASSWORD_RESET_NOTICE.param]);
  if (flag !== PASSWORD_RESET_NOTICE.value) return null;
  return <FormNotice tone="success">Your password is changed. Sign in with the new one.</FormNotice>;
}

/**
 * Sign in, then back to the page that asked for it (`?next=`) or the account. The sheet and the form are
 * static; the return path, the reset notice and the check for an existing session stream in.
 */
export default function SignInPage({ searchParams }: SignInPageProps) {
  return (
    <PageTransition>
      <AuthSheet
        {...AUTH_SHEETS.signIn}
        footer={
          <AuthSwitchLink to="sign-up" prompt="New to SOTTO?" searchParams={searchParams}>
            Create an account
          </AuthSwitchLink>
        }
      >
        <SignInForm
          nextField={<NextPathField searchParams={searchParams} />}
          notice={
            <Suspense fallback={null}>
              <PasswordResetNotice searchParams={searchParams} />
            </Suspense>
          }
        />
        <RedirectWhenSignedIn searchParams={searchParams} />
      </AuthSheet>
    </PageTransition>
  );
}
