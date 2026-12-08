import type { Metadata } from "next";

import { PageTransition } from "@/components/motion/page-transition";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";

import { ActionsSection } from "./_components/actions-section";
import { ColourSection } from "./_components/colour-section";
import { CommerceSection } from "./_components/commerce-section";
import { DesignHero } from "./_components/design-hero";
import { DrawingSection } from "./_components/drawing-section";
import { FormsSection } from "./_components/forms-section";
import { GridSection } from "./_components/grid-section";
import { InkBand } from "./_components/ink-band";
import { MotionSection } from "./_components/motion-section";
import { NewsletterBand } from "./_components/newsletter-band";
import { OverlaysSection } from "./_components/overlays-section";
import { PrinciplesSection } from "./_components/principles-section";
import { TitleBlock } from "./_components/title-block";
import { TypeSection } from "./_components/type-section";

export const metadata: Metadata = {
  title: "Design system",
  description: "Tokens, components and motion of the SOTTO storefront on one sheet.",
  robots: { index: false, follow: false },
};

/**
 * The living kitchen sink of the design system: every token, primitive and motion component on
 * the grounds it is allowed on. docs/DESIGN.md is the written rulebook that goes with it.
 */
export default function DesignSystemPage() {
  return (
    <PageTransition>
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <DesignHero />
        <PrinciplesSection />
        <ColourSection />
        <TypeSection />
        <GridSection />
        <ActionsSection />
        <FormsSection />
        <CommerceSection />
        <OverlaysSection />
        <MotionSection />
        <DrawingSection />
        <InkBand />
        <NewsletterBand />
        <TitleBlock />
      </main>
    </PageTransition>
  );
}
