import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountIdentity, AccountIdentitySkeleton } from "@/components/account/dashboard/account-identity";
import { AccountNav, AccountNavList } from "@/components/account/dashboard/account-nav";
import { AccountSheetRule, AccountSheetRuleFallback } from "@/components/account/dashboard/account-sheet-rule";
import { ReloadOnRestore } from "@/components/account/reload-on-restore";
import { Container, Grid, Section } from "@/components/ui/layout";

export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

const RULE_CLASSES = "mb-6 md:mb-10 lg:mb-14";

/**
 * The signed-in area: the sheet rule, then the account column (who is signed in, the numbered pages,
 * sign out) beside the page. On phones the pages become a row of tabs above it. The shell is static:
 * the session streams into the identity, and the path into the rule and the navigation, each under
 * its own <Suspense>. Every page still checks the session itself through the services it reads.
 *
 * The band is not named after a page heading: the layout outlives its pages, and pages left behind
 * stay in the document (hidden Activity), so no single heading id would name the page on screen.
 * It sits inside the store shell's <main> (MainLandmark), so it adds no landmark of its own.
 *
 * A copy of the area that the browser restores from its back/forward cache is reloaded
 * (ReloadOnRestore): after signing out, Back must not show the account again.
 */
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <Section as="div" spacing="none" className="pt-4 pb-section-sm md:pt-6">
      <ReloadOnRestore />
      <Container>
        <Suspense fallback={<AccountSheetRuleFallback className={RULE_CLASSES} />}>
          <AccountSheetRule className={RULE_CLASSES} />
        </Suspense>
        <Grid className="gap-y-10 md:gap-y-12">
          <div className="col-span-4 md:col-span-8 lg:col-span-3 xl:col-span-2">
            <div className="flex flex-col gap-10 lg:sticky lg:top-28">
              <div className="hidden lg:block">
                <Suspense fallback={<AccountIdentitySkeleton />}>
                  <AccountIdentity />
                </Suspense>
              </div>
              <Suspense fallback={<AccountNavList pathname={null} />}>
                <AccountNav />
              </Suspense>
            </div>
          </div>
          <div className="col-span-4 min-w-0 md:col-span-8 lg:col-span-9 lg:col-start-4">{children}</div>
        </Grid>
      </Container>
    </Section>
  );
}
