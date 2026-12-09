import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthSheet } from "@/components/account/auth-sheet";
import { ResetLinkProblem, ResetPasswordForm } from "@/components/account/reset-password-form";
import { PageTransition } from "@/components/motion/page-transition";
import { Skeleton } from "@/components/ui/skeleton";
import { TextLink } from "@/components/ui/text-link";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { routes } from "@/config/routes";
import { RESET_LINK_LIFETIME_MINUTES, isPasswordResetLinkUsable } from "@/server/account";

import { firstParam } from "../_components/next-path";
import { AUTH_SHEETS } from "../_components/sheets";

/** The URL carries a single-use secret: never indexed, and no links followed from it. */
export const metadata: Metadata = {
  title: "Set a new password",
  robots: { index: false, follow: false },
};

type ResetPasswordPageProps = PageProps<"/account/reset-password">;

/** The form's shape while the link is checked: one field, then the button. */
function ResetFormSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <VisuallyHidden>Checking the reset link</VisuallyHidden>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-13 w-full" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <Skeleton className="mt-2 h-15 w-full" />
    </div>
  );
}

/** The form for a link that still works; otherwise why it does not, and the way to a new one. */
async function ResetPasswordContent({ searchParams }: Pick<ResetPasswordPageProps, "searchParams">) {
  const token = firstParam((await searchParams).token)?.trim() ?? "";
  if (!token) return <ResetLinkProblem reason="missing" lifetimeMinutes={RESET_LINK_LIFETIME_MINUTES} />;
  if (!(await isPasswordResetLinkUsable(token))) {
    return <ResetLinkProblem reason="expired" lifetimeMinutes={RESET_LINK_LIFETIME_MINUTES} />;
  }
  return <ResetPasswordForm token={token} lifetimeMinutes={RESET_LINK_LIFETIME_MINUTES} />;
}

/** Choose a new password through the emailed link (`?token=`), then sign in with it. */
export default function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  return (
    <PageTransition>
      <AuthSheet
        {...AUTH_SHEETS.resetPassword}
        footer={
          <p className="flex flex-wrap items-center gap-x-3 text-small text-fg-muted">
            <span>Know your password?</span>
            <TextLink href={routes.signIn()} variant="standalone">
              Sign in
            </TextLink>
          </p>
        }
      >
        <Suspense fallback={<ResetFormSkeleton />}>
          <ResetPasswordContent searchParams={searchParams} />
        </Suspense>
      </AuthSheet>
    </PageTransition>
  );
}
