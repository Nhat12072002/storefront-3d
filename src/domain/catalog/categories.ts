/**
 * Category tree rules. A product belongs to its own category and to every ancestor of it, so the
 * "Speakers" page and its product count include what sits in a child category.
 */

export interface CategoryNode {
  slug: string;
  parentSlug: string | null;
}

/** The category followed by its ancestors, nearest first. A cycle or an unknown parent ends the walk. */
function getCategoryPath(slug: string, parentBySlug: ReadonlyMap<string, string | null>): string[] {
  const path: string[] = [];
  let current: string | null = slug;
  while (current !== null && !path.includes(current)) {
    path.push(current);
    const parent: string | null = parentBySlug.get(current) ?? null;
    current = parent !== null && parentBySlug.has(parent) ? parent : null;
  }
  return path;
}

/** Path (self, then ancestors) of every category, keyed by slug. */
export function buildCategoryPaths(nodes: readonly CategoryNode[]): Map<string, string[]> {
  const parentBySlug = new Map(nodes.map((node) => [node.slug, node.parentSlug]));
  return new Map(nodes.map((node) => [node.slug, getCategoryPath(node.slug, parentBySlug)]));
}

/**
 * Product count per category including its descendants.
 *
 * @param directCounts products filed directly under each category, keyed by slug
 */
export function rollUpCategoryCounts(
  nodes: readonly CategoryNode[],
  directCounts: ReadonlyMap<string, number>,
): Map<string, number> {
  const totals = new Map<string, number>(nodes.map((node) => [node.slug, 0]));
  for (const [slug, path] of buildCategoryPaths(nodes)) {
    const count = directCounts.get(slug) ?? 0;
    for (const member of path) {
      totals.set(member, (totals.get(member) ?? 0) + count);
    }
  }
  return totals;
}
