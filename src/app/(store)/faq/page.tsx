import { contentMetadata } from "@/components/content/content-metadata";
import { FaqSheet } from "@/components/content/faq/faq-sheet";
import { faqPageJsonLd } from "@/components/content/faq/faq-structured-data";
import { loadHelpFacts } from "@/components/content/help-facts";
import { JsonLd } from "@/components/content/json-ld";
import { PageTransition } from "@/components/motion/page-transition";
import { AskTheStudio } from "@/components/support/ask-the-studio";
import { routes } from "@/config/routes";
import { buildFaqGroups } from "@/content/faq";

export const metadata = contentMetadata({
  title: "Questions and answers",
  description: "Shipping, returns, the warranty, the pieces we stock and how the demo store works, answered in plain words.",
  path: routes.faq(),
});

/**
 * The questions page. Its answers read the shipping methods from a cached catalogue read, so the
 * page is prerendered and follows a change to shipping when that cache is expired.
 */
export default async function FaqPage() {
  const groups = buildFaqGroups(await loadHelpFacts());

  return (
    <PageTransition>
      <JsonLd data={faqPageJsonLd(groups)} />
      <FaqSheet groups={groups} />
      <AskTheStudio eyebrow="Not answered here?" />
    </PageTransition>
  );
}
