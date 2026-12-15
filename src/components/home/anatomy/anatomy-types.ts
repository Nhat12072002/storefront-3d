import type { ModelDescriptor } from "@/lib/three/model-descriptor";
import type { PartEntry } from "@/lib/three/product-parts";

/** A numbered dot of an exploded still, in percent of the square picture. */
export interface AnatomyDot {
  part: string;
  x: number;
  y: number;
}

export interface AnatomyStill {
  src: string;
  alt: string;
}

/** What an Anatomy drawing shows of one product (anatomy-data.ts), as plain values for the client. */
export interface AnatomyData {
  product: { slug: string; name: string; dimensions: string };
  /** The live model, or null where the product has none the live view may show. */
  model: ModelDescriptor | null;
  color: { key: string; name: string };
  parts: PartEntry[];
  /** The assembled pose: the live view's first frame. */
  angleStill: AnatomyStill | null;
  /** The product taken apart, with its dots; shown at rest. */
  explodedStill: (AnatomyStill & { dots: AnatomyDot[] }) | null;
}
