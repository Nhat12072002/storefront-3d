import { Accordion } from "@/components/ui/accordion";
import { Container, Grid, Section } from "@/components/ui/layout";
import { SheetRule } from "@/components/ui/sheet-rule";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { countFaqEntries, type FaqAnswerPart, type FaqEntry, type FaqGroup } from "@/content/faq";
import { padFigure } from "@/lib/utils";

import { SectionIndex } from "../section-index";

import { OpenLinkedQuestion } from "./open-linked-question";

export const FAQ_HEADING_ID = "faq-title";

function AnswerPart({ part }: { part: FaqAnswerPart }) {
  if (typeof part === "string") return <p>{part}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {part.items.map((item) => (
        <li key={item} className="flex gap-4">
          <span aria-hidden="true" className="mt-[0.8em] h-px w-3 shrink-0 bg-accent-line" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function Answer({ entry }: { entry: FaqEntry }) {
  return (
    <div className="flex flex-col gap-4">
      {entry.answer.map((part, index) => (
        <AnswerPart key={index} part={part} />
      ))}
      {entry.links ? (
        <ul className="flex flex-wrap gap-x-8">
          {entry.links.map((link) => (
            <li key={link.href}>
              <TextLink href={link.href} variant="standalone">
                {link.label}
              </TextLink>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function FaqGroupSection({ group, index }: { group: FaqGroup; index: number }) {
  const titleId = `${group.id}-title`;
  return (
    <section id={group.id} aria-labelledby={titleId} className="scroll-mt-8">
      <div className="flex items-baseline justify-between gap-6">
        <h2 id={titleId} className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-baseline text-title">
          <span className="type-figure text-small text-accent">{padFigure(index + 1)}</span>
          <span>{group.title}</span>
        </h2>
        <p className="shrink-0 type-label text-fg-muted">
          <span className="type-figure text-fg">{padFigure(group.entries.length)}</span>
          <span className="max-sm:sr-only"> questions</span>
        </p>
      </div>
      <Accordion
        className="mt-6 md:mt-8"
        headingLevel={3}
        items={group.entries.map((entry) => ({ id: entry.id, title: entry.question, content: <Answer entry={entry} /> }))}
      />
    </section>
  );
}

/**
 * The questions page: the title with the number of answers, then the groups as accordions beside
 * an index that follows the reading (sticky on wide screens). Each question is an anchor, and a
 * link to one opens it (OpenLinkedQuestion).
 */
export function FaqSheet({ groups }: { groups: readonly FaqGroup[] }) {
  const total = countFaqEntries(groups);

  return (
    <Section spacing="none" aria-labelledby={FAQ_HEADING_ID} className="pt-4 pb-section md:pt-6">
      <Container>
        <SheetRule
          items={[{ label: "Home", href: routes.home() }, { label: "Questions and answers" }]}
          note="Sheet — Questions"
          className="mb-10 md:mb-14"
        />
        <Grid className="gap-y-8">
          <div className="col-span-4 md:col-span-8 lg:col-span-9">
            <h1 id={FAQ_HEADING_ID} className="text-display">
              <span className="block">Questions</span>
              <span className="block">
                and answers{" "}
                <span aria-hidden="true" className="ml-1 inline-block type-label whitespace-nowrap text-fg-muted">
                  <span className="type-figure text-fg">{padFigure(total)}</span> answers
                </span>
              </span>
            </h1>
            <p className="mt-6 max-w-[46ch] text-lead text-fg-muted md:mt-8">
              Orders, delivery, returns and the pieces themselves, answered once and kept to the facts of the shop.
            </p>
          </div>
        </Grid>

        <Grid className="mt-14 gap-y-12 md:mt-20">
          <div className="col-span-4 md:col-span-8 lg:sticky lg:top-28 lg:col-span-3 lg:self-start">
            <SectionIndex
              title="Contents"
              items={groups.map((group) => ({ id: group.id, label: group.title, note: padFigure(group.entries.length) }))}
              listClassName="sm:grid sm:grid-cols-2 sm:gap-x-gutter lg:flex"
            />
            <p className="mt-8 hidden max-w-[28ch] text-small text-fg-muted lg:block">
              Not answered here? <TextLink href={routes.contact()}>Write to the studio</TextLink>.
            </p>
          </div>
          <div className="col-span-4 flex flex-col gap-16 md:col-span-8 md:gap-20 lg:col-span-8 lg:col-start-5">
            {groups.map((group, index) => (
              <FaqGroupSection key={group.id} group={group} index={index} />
            ))}
            <OpenLinkedQuestion />
          </div>
        </Grid>
      </Container>
    </Section>
  );
}
