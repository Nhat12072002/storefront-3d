import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Grid, Section } from "@/components/ui/layout";
import { Pagination } from "@/components/ui/pagination";
import { Price } from "@/components/ui/price";
import { SpecList } from "@/components/ui/spec-list";
import { Swatch } from "@/components/ui/swatch";
import { routes } from "@/config/routes";

import { SectionHeader } from "./section-header";
import { SpecimenRow } from "./specimen-row";

/** Sample data from docs/CATALOG-PLAN.md (prices in cents). */
const SOTTO_ONE_CENTS = 44_900;
const SOTTO_RADIO_CENTS = 29_900;
const SOTTO_RADIO_WAS_CENTS = 34_900;
const NORDHAVN_LINE_FROM_CENTS = 54_900;
const SOTTO_ONE_COLOURS = [
  { name: "Graphite", hex: "#2e2e30" },
  { name: "Stone", hex: "#cfcdc6" },
  { name: "Blueprint", hex: "#2456d6" },
  { name: "Sand", hex: "#c9b79c" },
] as const;

const SPECS = [
  { term: "Driver", value: "Ø 40 mm, beryllium dome" },
  { term: "Impedance", value: "32 ohms" },
  { term: "Weight", value: "286 g" },
  { term: "Battery", value: "Up to 40 h" },
  { term: "Bluetooth", value: "5.4, LDAC, AAC" },
  { term: "In the box", value: "Case, 1.2 m cable" },
] as const;

const SAMPLE_PAGE = 3;
const SAMPLE_PAGE_COUNT = 12;

function shopPageHref(page: number): string {
  return page === 1 ? routes.shop() : `${routes.shop()}?page=${page}`;
}

export function CommerceSection() {
  return (
    <Section aria-labelledby="commerce-title">
      <Container>
        <SectionHeader
          index={7}
          label="Commerce"
          headingId="commerce-title"
          title="Prices, states and specs in mono."
          intro="Money is integer cents formatted once. Figures use tabular mono digits so a column of prices lines up. Sample data, not live stock."
        />
        <Grid className="gap-y-12">
          <div className="col-span-4 md:col-span-8 lg:col-span-5">
            <Breadcrumbs
              items={[
                { label: "Shop", href: routes.shop() },
                { label: "Headphones", href: routes.category("headphones") },
                { label: "Sotto One" },
              ]}
            />
            <div className="mt-8 flex flex-wrap gap-2">
              <Badge tone="strong">Best seller</Badge>
              <Badge tone="accent">New</Badge>
              <Badge tone="success">In stock</Badge>
              <Badge tone="warning">Low stock</Badge>
              <Badge tone="error">Sold out</Badge>
            </div>
            <p className="mt-6 text-title">Sotto One</p>
            <Price amount={SOTTO_ONE_CENTS} size="xl" className="mt-2" />
            <p className="mt-8 type-label text-fg-muted">Colour — Graphite</p>
            <ul className="mt-3 flex gap-3" aria-label="Colours">
              {SOTTO_ONE_COLOURS.map((colour, index) => (
                <li key={colour.name}>
                  <Swatch hex={colour.hex} name={colour.name} isSelected={index === 0} />
                </li>
              ))}
            </ul>
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-7">
            <SpecList items={SPECS} columns={2} />
          </div>
        </Grid>
        <div className="mt-16">
          <SpecimenRow label="Price · sizes">
            <Price amount={SOTTO_ONE_CENTS} size="sm" />
            <Price amount={SOTTO_ONE_CENTS} size="md" />
            <Price amount={SOTTO_ONE_CENTS} size="lg" />
            <Price amount={NORDHAVN_LINE_FROM_CENTS} prefix="From" size="lg" />
          </SpecimenRow>
          <SpecimenRow label="Price · sale">
            <Price amount={SOTTO_RADIO_CENTS} compareAt={SOTTO_RADIO_WAS_CENTS} size="lg" />
            <Price amount={SOTTO_RADIO_CENTS} compareAt={SOTTO_RADIO_WAS_CENTS} isDiscountShown size="lg" />
          </SpecimenRow>
          <SpecimenRow label="Pagination">
            <Pagination page={SAMPLE_PAGE} pageCount={SAMPLE_PAGE_COUNT} hrefForPage={shopPageHref} />
          </SpecimenRow>
        </div>
      </Container>
    </Section>
  );
}
