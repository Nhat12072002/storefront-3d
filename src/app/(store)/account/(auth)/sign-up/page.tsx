import type { Metadata } from "next";

import { AuthSheet } from "@/components/account/auth-sheet";
import { SignUpForm } from "@/components/account/sign-up-form";
import { PageTransition } from "@/components/motion/page-transition";

import { AuthSwitchLink, NextPathField, RedirectWhenSignedIn } from "../_components/next-path";
import { AUTH_SHEETS } from "../_components/sheets";

export const metadata: Metadata = {
  title: "Create an account",
  robots: { index: false, follow: true },
};

/**
 * Create an account, signed in at once, then back to the page that asked for it (`?next=`) or the
 * account. Static sheet and form; the return path and the check for an existing session stream in.
 */
export default function SignUpPage({ searchParams }: PageProps<"/account/sign-up">) {
  return (
    <PageTransition>
      <AuthSheet
        {...AUTH_SHEETS.signUp}
        footer={
          <AuthSwitchLink to="sign-in" prompt="Already have an account?" searchParams={searchParams}>
            Sign in
          </AuthSwitchLink>
        }
      >
        <SignUpForm nextField={<NextPathField searchParams={searchParams} />} />
        <RedirectWhenSignedIn searchParams={searchParams} />
      </AuthSheet>
    </PageTransition>
  );
}
