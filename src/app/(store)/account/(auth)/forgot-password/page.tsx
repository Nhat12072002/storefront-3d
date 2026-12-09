import type { Metadata } from "next";

import { AuthSheet } from "@/components/account/auth-sheet";
import { ForgotPasswordForm } from "@/components/account/forgot-password-form";
import { PageTransition } from "@/components/motion/page-transition";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";

import { AUTH_SHEETS } from "../_components/sheets";

export const metadata: Metadata = {
  title: "Forgot your password",
  robots: { index: false, follow: true },
};

/** Ask for a reset link by email. Fully static: the answer comes from the action. */
export default function ForgotPasswordPage() {
  return (
    <PageTransition>
      <AuthSheet
        {...AUTH_SHEETS.forgotPassword}
        footer={
          <p className="flex flex-wrap items-center gap-x-3 text-small text-fg-muted">
            <span>Remembered it?</span>
            <TextLink href={routes.signIn()} variant="standalone">
              Back to sign in
            </TextLink>
          </p>
        }
      >
        <ForgotPasswordForm />
      </AuthSheet>
    </PageTransition>
  );
}
