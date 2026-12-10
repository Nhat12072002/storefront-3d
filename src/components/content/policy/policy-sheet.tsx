import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { ICON_PROPS } from "@/components/ui/icon";
import { Container, Grid, Section } from "@/components/ui/layout";
import { SheetRule } from "@/components/ui/sheet-rule";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { POLICY_SLUGS, routes } from "@/config/routes";
import { formatDocumentDate } from "@/content/facts";
import { POLICY_META, type PolicyMeta, type PolicySection } from "@/content/policies";
import { padFigure } from "@/lib/utils";

import { SectionIndex } from "../section-index";
import { PolicyBlocks } from "./policy-blocks";
import { PolicyTitleBlock } from "./policy-title-block";

const HEADING_ID = "policy-title";

function sheetNumber(meta: PolicyMeta): string {
  return `${padFigure(POLICY_SLUGS.indexOf(meta.slug) + 1)} / ${padFigure(POLICY_SLUGS.length)}`;
}

function PolicySectionView({ section, index }: { section: PolicySection; index: number }) {
  const titleId = `${section.id}-title`;
  return (
    <section id={section.id} aria-labelledby={titleId} className="scroll-mt-8 border-t border-line pt-8 pb-14 md:pt-10 md:pb-16">
      <h2 id={titleId} className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-baseline text-title">
        <span className="type-figure text-small text-accent">{padFigure(index + 1)}</span>
        <span>{section.title}</span>
      </h2>
      <div className="mt-6 md:mt-8 md:pl-10">
        <PolicyBlocks blocks={section.blocks} />
      </div>
    </section>
  );
}

/** The other policy sheets, as the next pages of the set. */
function OtherSheets({ current }: { current: PolicyMeta }) {
  const others = POLICY_SLUGS.filter((slug) => slug !== current.slug).map((slug) => POLICY_META[slug]);
  return (
    <nav aria-label="Other policies" className="mt-section-sm">
      <p className="type-label text-fg-muted">Other sheets</p>
      <ul className="mt-4 grid border-t border-line md:grid-cols-3">
        {others.map((meta) => (
          <li key={meta.slug} className="border-b border-line md:border-b-0 md:not-first:border-l md:not-first:pl-gutter">
            <Link
              href={routes.policy(meta.slug)}
              className="group/sheet flex min-h-11 flex-col gap-3 py-5 pr-4 transition-colors duration-base hover:text-accent md:py-6"
            >
              <span className="type-label text-fg-muted">
                Policy <span className="type-figure">{sheetNumber(meta)}</span>
              </span>
              <span className="flex items-center justify-between gap-4 text-title-sm font-light">
                {meta.title}
                <ArrowRight
                  {...ICON_PROPS}
                  className="size-4 shrink-0 transition-transform duration-base ease-out group-hover/sheet:translate-x-0.5"
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export interface PolicySheetProps {
  meta: PolicyMeta;
  sections: readonly PolicySection[];
}

/**
 * One policy as a drawing sheet: the title and its summary with the revision date, then the numbered
 * sections beside their contents (sticky on wide screens), the title block, and the other sheets.
 */
export function PolicySheet({ meta, sections }: PolicySheetProps) {
  const sheet = sheetNumber(meta);

  return (
    <Section spacing="none" aria-labelledby={HEADING_ID} className="pt-4 pb-section-sm md:pt-6">
      <Container>
        <SheetRule
          items={[{ label: "Home", href: routes.home() }, { label: meta.title }]}
          note={`Sheet — Policy ${sheet}`}
          className="mb-10 md:mb-14"
        />
        <Grid className="gap-y-8">
          <div className="col-span-4 md:col-span-8 lg:col-span-8">
            <h1 id={HEADING_ID} className="max-w-[14ch] text-display">
              {meta.title}
            </h1>
            <p className="mt-6 max-w-[46ch] text-lead text-fg-muted md:mt-8">{meta.summary}</p>
          </div>
          <dl className="col-span-4 grid grid-cols-2 gap-x-gutter self-end md:col-span-8 lg:col-span-3 lg:col-start-10 lg:grid-cols-1 lg:gap-y-5">
            <div className="flex flex-col gap-1.5 border-t border-line pt-3">
              <dt className="type-label text-fg-muted">Last updated</dt>
              <dd className="type-label type-figure text-fg">
                <time dateTime={meta.lastUpdated}>{formatDocumentDate(meta.lastUpdated)}</time>
              </dd>
            </div>
            <div className="flex flex-col gap-1.5 border-t border-line pt-3">
              <dt className="type-label text-fg-muted">Sections</dt>
              <dd className="type-label type-figure text-fg">{padFigure(sections.length)}</dd>
            </div>
          </dl>
        </Grid>

        <Grid className="mt-14 gap-y-10 md:mt-20">
          <div className="col-span-4 md:col-span-8 lg:sticky lg:top-28 lg:col-span-3 lg:self-start">
            <SectionIndex
              title="On this sheet"
              items={sections.map((section) => ({ id: section.id, label: section.title }))}
              listClassName="sm:grid sm:grid-cols-2 sm:gap-x-gutter lg:flex"
            />
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-8 lg:col-start-5">
            {sections.map((section, index) => (
              <PolicySectionView key={section.id} section={section} index={index} />
            ))}
            <PolicyTitleBlock meta={meta} sheet={sheet} />
          </div>
        </Grid>

        <OtherSheets current={meta} />
      </Container>
    </Section>
  );
}

/** Stands in for a sheet while it streams in. */
export function PolicySheetSkeleton() {
  return (
    <Container className="pt-4 pb-section-sm md:pt-6">
      <div role="status" className="flex flex-col gap-10 md:gap-14">
        <VisuallyHidden>Loading the policy</VisuallyHidden>
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-16 w-64 md:h-28 md:w-[32rem]" />
        <Skeleton className="h-6 w-full max-w-xl" />
        <Skeleton className="h-[50svh] w-full" />
      </div>
    </Container>
  );
}
