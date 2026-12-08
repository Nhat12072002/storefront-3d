/**
 * Review copy. Each text is written for one product, so the details it mentions (battery life, a dial,
 * a phono input) are true of that product. The seed hands texts out to customers who bought the
 * product and had it delivered; a product never shows the same text twice.
 */
export type SeedReviewText = {
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  body: string;
};

/** Texts per product slug. */
export type SeedReviewTexts = Readonly<Record<string, readonly SeedReviewText[]>>;
