import { Container, Grid, Section } from "@/components/ui/layout";
import { cn } from "@/lib/utils";

import { SectionHeader } from "./section-header";

const COLUMN_COUNT = 12;

/** Columns 5 to 8 appear from md, 9 to 12 from lg: the grid is 4, 8 and 12 columns wide. */
function columnVisibility(column: number): string {
  if (column > 8) return "hidden lg:flex";
  if (column > 4) return "hidden md:flex";
  return "flex";
}

const SPACING_TOKENS = [
  { token: "margin", value: "20 → 64", use: "Outer page margin (px-margin)" },
  { token: "gutter", value: "12 → 24", use: "Between columns (gap-x-gutter)" },
  { token: "section", value: "72 → 168", use: "Between page sections (py-section)" },
  { token: "section-sm", value: "48 → 96", use: "Bands and compact sections" },
  { token: "header", value: "72", use: "Header height; anchors stop below it" },
  { token: "page", value: "1536", use: "Maximum content width (max-w-page)" },
] as const;

export function GridSection() {
  return (
    <Section aria-labelledby="grid-title">
      <Container>
        <SectionHeader
          index={4}
          label="Grid"
          headingId="grid-title"
          title="Twelve columns, wide margins, hairline rhythm."
          intro="Four columns on phones, eight from 768 px, twelve from 1024 px. Text blocks stop at about 60 characters; pictures may run to the margins."
        />
        <Grid aria-hidden="true" className="h-40 md:h-56">
          {Array.from({ length: COLUMN_COUNT }, (_, index) => index + 1).map((column) => (
            <div
              key={column}
              className={cn(
                columnVisibility(column),
                "flex-col justify-between border-x border-accent-line/30 bg-accent-line/8 p-2 type-label text-accent",
              )}
            >
              <span className="type-figure">{String(column).padStart(2, "0")}</span>
              <span className="h-px w-full bg-accent-line/40" />
            </div>
          ))}
        </Grid>
        <dl className="mt-12 grid gap-x-gutter md:mt-16 md:grid-cols-2 lg:grid-cols-3">
          {SPACING_TOKENS.map((entry) => (
            <div key={entry.token} className="flex items-baseline justify-between gap-4 border-t border-line py-4">
              <dt>
                <span className="block type-label">{entry.token}</span>
                <span className="mt-1 block text-small text-fg-muted">{entry.use}</span>
              </dt>
              <dd className="shrink-0 type-label type-figure text-fg-muted">{entry.value} px</dd>
            </div>
          ))}
        </dl>
      </Container>
    </Section>
  );
}
