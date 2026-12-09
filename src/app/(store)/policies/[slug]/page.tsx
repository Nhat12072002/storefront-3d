import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { contentMetadata } from "@/components/content/content-metadata";
import { loadHelpFacts } from "@/components/content/help-facts";
import { PolicySheet, PolicySheetSkeleton } from "@/components/content/policy/policy-sheet";
import { PageTransition } from "@/components/motion/page-transition";
import { POLICY_SLUGS, routes } from "@/config/routes";
import { POLICY_META, buildPolicySections, isPolicySlug } from "@/content/policies";

type PolicyPageProps = PageProps<"/policies/[slug]">;

export function generateStaticParams() {
  return POLICY_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PolicyPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isPolicySlug(slug)) return { title: "Not found" };
  const meta = POLICY_META[slug];
  return contentMetadata({ title: meta.documentTitle, description: meta.summary, path: routes.policy(slug) });
}

async function PolicyContent({ params }: Pick<PolicyPageProps, "params">) {
  const { slug } = await params;
  if (!isPolicySlug(slug)) notFound();
  const facts = await loadHelpFacts();
  return <PolicySheet meta={POLICY_META[slug]} sections={buildPolicySections(slug, facts)} />;
}

/** A store policy (shipping, returns and warranty, privacy, terms of sale) as a numbered sheet. */
export default function PolicyPage({ params }: PolicyPageProps) {
  return (
    <PageTransition>
      <Suspense fallback={<PolicySheetSkeleton />}>
        <PolicyContent params={params} />
      </Suspense>
    </PageTransition>
  );
}
