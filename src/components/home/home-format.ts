const NUMBER_WORDS = [
  "no",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
] as const;

const INDEX_DIGITS = 2;

/** Small counts read better as words in a sentence ("five categories"); larger ones stay figures. */
export function countInWords(count: number): string {
  return NUMBER_WORDS[count] ?? String(count);
}

/** "1 product" / "6 products". */
export function productCountLabel(count: number): string {
  return count === 1 ? "1 product" : `${count} products`;
}

/** Position in a numbered list, as the drawings print it: 1 becomes "01". */
export function indexNumber(position: number): string {
  return String(position).padStart(INDEX_DIGITS, "0");
}
