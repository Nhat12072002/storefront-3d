/**
 * The category tree as the category dialog needs it. Pure, safe on the server and the client; the
 * service checks the same rule again when it saves.
 */
import type { AdminCategoryRow, AdminOption } from "@/server/admin";

type TreeRow = Pick<AdminCategoryRow, "id" | "parentId" | "name" | "position">;

/** A category and every category under it, however deep. */
function branchIds(categoryId: string, rows: readonly TreeRow[]): Set<string> {
  const branch = new Set([categoryId]);
  let isGrowing = true;
  while (isGrowing) {
    isGrowing = false;
    for (const row of rows) {
      if (row.parentId !== null && branch.has(row.parentId) && !branch.has(row.id)) {
        branch.add(row.id);
        isGrowing = true;
      }
    }
  }
  return branch;
}

/** Where a category may sit: under any category outside its own branch, so the tree never loops. */
export function parentChoices(rows: readonly TreeRow[], categoryId: string | null): AdminOption[] {
  const excluded = categoryId === null ? new Set<string>() : branchIds(categoryId, rows);
  return rows.filter((row) => !excluded.has(row.id)).map((row) => ({ value: row.id, label: row.name }));
}

/** A new category goes last in the menu, unless the order is already at its highest number. */
export function nextCategoryPosition(rows: readonly TreeRow[], maxPosition: number): number {
  const next = rows.reduce((highest, row) => Math.max(highest, row.position + 1), 0);
  return Math.min(next, maxPosition);
}
