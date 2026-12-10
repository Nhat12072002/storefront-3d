import { slugify } from "@/lib/utils";

/** The catalogue writes SKUs as short segments: "SOT-ONE-GRA-LTH". */
const SKU_SEGMENT_LENGTH = 3;

/**
 * The SKU the forms suggest until one is typed: every word of the parts (slug, colour key, finish)
 * cut to three characters, uppercase, "sotto-one" + "graphite" + "Leather" giving "SOT-ONE-GRA-LEA".
 * The save still checks that no other variant uses it.
 */
export function suggestSku(parts: readonly string[]): string {
  return parts
    .flatMap((part) => slugify(part).split("-"))
    .filter((segment) => segment.length > 0)
    .map((segment) => segment.slice(0, SKU_SEGMENT_LENGTH).toUpperCase())
    .join("-");
}
