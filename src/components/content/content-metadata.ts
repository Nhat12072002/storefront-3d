import type { Metadata } from "next";

import { STORE } from "@/config/store";
import { storeSocialImage } from "@/lib/social-image";

/** Open Graph wants an underscore locale; STORE.locale is a BCP 47 tag. */
const OPEN_GRAPH_LOCALE = STORE.locale.replace("-", "_");

export interface ContentImage {
  url: string;
  width: number;
  height: number;
  alt: string;
}

export interface ContentMetadataInput {
  title: string;
  description: string;
  /** The page's path, built with routes.*: the canonical URL and og:url (metadataBase makes them absolute). */
  path: string;
  /** The picture a shared link shows. Defaults to the store's card (storeSocialImage). */
  image?: ContentImage;
}

/**
 * Title, description, canonical URL and Open Graph of a content page. A page's openGraph replaces the
 * root layout's whole object, so the shared fields (site name, locale, type) are restated here, and
 * so is a picture: without one, a shared link would show none.
 */
export function contentMetadata({ title, description, path, image = storeSocialImage() }: ContentMetadataInput): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: STORE.name,
      locale: OPEN_GRAPH_LOCALE,
      title,
      description,
      url: path,
      images: [image],
    },
  };
}
