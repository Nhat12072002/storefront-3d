import { serializeJsonLd } from "@/components/product/lib/structured-data";

/** Structured data for search engines, rendered in the page as the Next.js JSON-LD guide describes. */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
