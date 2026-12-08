import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageTransition } from "@/components/motion/page-transition";
import { ListingBody, ListingSkeleton } from "@/components/shop/listing-body";
import { ListingHero } from "@/components/shop/listing-hero";
import { collectionPictureId } from "@/components/shop/listing-pictures";
import { summarizeListing, titleLines } from "@/components/shop/listing-summary";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";
import { routes } from "@/config/routes";
import { padFigure } from "@/lib/utils";
import { getCollectionBySlug, getCollections } from "@/server/catalog";

const HEADING_ID = "listing-title";
/** Listed when there is no collection: Cache Components needs one entry, and it renders as not found. */
const PLACEHOLDER_SLUG = "studio-reference";

type CollectionPageProps = PageProps<"/collections/[slug]">;

export async function generateStaticParams() {
  const collections = await getCollections();
  const params = collections.map((collection) => ({ slug: collection.slug }));
  return params.length > 0 ? params : [{ slug: PLACEHOLDER_SLUG }];
}

export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const collection = await getCollectionBySlug((await params).slug);
  if (!collection) return { title: "Not found" };
  return {
    title: collection.name,
    description: collection.description,
    alternates: { canonical: routes.collection(collection.slug) },
  };
}

async function CollectionContent({ params, searchParams }: CollectionPageProps) {
  const slug = (await params).slug;
  const [collection, collections] = await Promise.all([getCollectionBySlug(slug), getCollections()]);
  if (!collection) notFound();

  const position = collections.findIndex((entry) => entry.slug === collection.slug) + 1;
  const summary = await summarizeListing({ collection: collection.slug });

  return (
    <>
      <ListingHero
        headingId={HEADING_ID}
        breadcrumbs={[
          { label: "Home", href: routes.home() },
          { label: "Shop", href: routes.shop() },
          { label: collection.name },
        ]}
        meta={`Collection ${padFigure(position)} / ${padFigure(collections.length)}`}
        titleLines={titleLines(collection.name)}
        description={collection.description}
        facts={summary.facts}
        pictureId={collectionPictureId(collection.slug)}
        standIn={summary.standIn}
        orientation="landscape"
      />
      <Suspense fallback={<ListingSkeleton />}>
        <ListingBody
          scope={{ kind: "collection", slug: collection.slug }}
          searchParams={searchParams}
          fixed={{ collection: collection.slug }}
        />
      </Suspense>
    </>
  );
}

/** One collection: a set chosen to work together, in the studio's order. */
export default function CollectionPage(props: CollectionPageProps) {
  return (
    <PageTransition>
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <Suspense fallback={<ListingSkeleton />}>
          <CollectionContent {...props} />
        </Suspense>
      </main>
    </PageTransition>
  );
}
