import type { Metadata } from "next";
import { Suspense } from "react";

import { contentMetadata } from "@/components/content/content-metadata";
import { PageTransition } from "@/components/motion/page-transition";
import { ListingBody, ListingSkeleton } from "@/components/shop/listing-body";
import { ListingHero } from "@/components/shop/listing-hero";
import { SHOP_PICTURE_ID } from "@/components/shop/listing-pictures";
import { summarizeListing } from "@/components/shop/listing-summary";
import { routes } from "@/config/routes";

const HEADING_ID = "listing-title";
const DESCRIPTION =
  "Headphones, earbuds, speakers, turntables and hi-fi from independent makers, each measured in our listening room before it is listed.";

export const metadata: Metadata = contentMetadata({ title: "Shop", description: DESCRIPTION, path: routes.shop() });

async function ShopHero() {
  const summary = await summarizeListing({});
  return (
    <ListingHero
      headingId={HEADING_ID}
      breadcrumbs={[{ label: "Home", href: routes.home() }, { label: "Shop" }]}
      meta="Sheet 00 — The whole range"
      titleLines={["Everything", "we stock."]}
      description={DESCRIPTION}
      facts={summary.facts}
      pictureId={SHOP_PICTURE_ID}
      standIn={summary.standIn}
      orientation="landscape"
    />
  );
}

/** Every product, with the filters, the sort and the pages in the URL. */
export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  return (
    <PageTransition>
      <ShopHero />
      <Suspense fallback={<ListingSkeleton />}>
        <ListingBody scope={{ kind: "shop" }} searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}
