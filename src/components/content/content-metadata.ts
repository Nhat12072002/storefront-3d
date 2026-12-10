import type { Metadata } from "next";

import { STORE } from "@/config/store";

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
  image?: ContentImage;
}

/**
 * Title, description, canonical URL and Open Graph of a content page. A page's openGraph replaces the
 * root layout's whole object, so the shared fields (site name, locale, type) are restated here.
 */
export function contentMetadata({ title, description, path, image }: ContentMetadataInput): Metadata {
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
      ...(image ? { images: [image] } : {}),
    },
  };
}
