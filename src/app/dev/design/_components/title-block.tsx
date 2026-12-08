import { Container, Section } from "@/components/ui/layout";
import { Wordmark } from "@/components/ui/wordmark";
import { STORE } from "@/config/store";

const ROWS = [
  { term: "Drawn", value: `${STORE.name} studio` },
  { term: "Sheet", value: "1 of 1" },
  { term: "Revision", value: "1.0" },
  { term: "Scale", value: "Fluid, 390–1440 px" },
  { term: "Rulebook", value: "docs/DESIGN.md" },
  { term: "Year", value: "2026" },
] as const;

/** The title block of an engineering drawing closes the sheet. */
export function TitleBlock() {
  return (
    <Section spacing="compact" aria-label="Sheet information">
      <Container>
        <div className="grid border border-line-strong md:grid-cols-[1fr_2fr]">
          <div className="flex items-end border-b border-line-strong p-5 md:border-r md:border-b-0 md:p-6">
            <Wordmark isAssembling={false} className="text-title" />
          </div>
          {/* Cells draw their bottom and left rules; the clipped negative margins hide the outer ones. */}
          <div className="overflow-hidden">
            <dl className="-mb-px -ml-px grid grid-cols-2 lg:grid-cols-3">
              {ROWS.map((row) => (
                <div key={row.term} className="border-b border-l border-line p-4 md:p-5">
                  <dt className="type-label text-fg-muted">{row.term}</dt>
                  <dd className="mt-2 type-label type-figure text-fg">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Container>
    </Section>
  );
}
