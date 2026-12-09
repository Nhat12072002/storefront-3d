import { answerText, type FaqGroup } from "@/content/faq";

/** schema.org FAQPage of every question on the page, with the same answer text the page shows. */
export function faqPageJsonLd(groups: readonly FaqGroup[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: groups.flatMap((group) =>
      group.entries.map((entry) => ({
        "@type": "Question",
        name: entry.question,
        acceptedAnswer: { "@type": "Answer", text: answerText(entry) },
      })),
    ),
  };
}
