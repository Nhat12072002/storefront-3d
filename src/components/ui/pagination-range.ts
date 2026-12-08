export type PaginationEntry = { kind: "page"; page: number } | { kind: "gap"; key: string };

/** Pages shown on each side of the current one before a gap. */
const DEFAULT_SIBLINGS = 1;

/**
 * The page numbers to show for `current` of `total`: always the first and last page, the current
 * page with its siblings, and a gap where pages are skipped. 1 2 3 … 9, 1 … 4 5 6 … 9, 1 … 7 8 9.
 */
export function paginationRange(current: number, total: number, siblings = DEFAULT_SIBLINGS): PaginationEntry[] {
  if (total <= 0) return [];
  const start = Math.max(2, current - siblings);
  const end = Math.min(total - 1, current + siblings);
  const entries: PaginationEntry[] = [{ kind: "page", page: 1 }];

  if (start > 2) entries.push({ kind: "gap", key: "gap-start" });
  for (let page = start; page <= end; page += 1) entries.push({ kind: "page", page });
  if (end < total - 1) entries.push({ kind: "gap", key: "gap-end" });
  if (total > 1) entries.push({ kind: "page", page: total });

  return entries;
}
