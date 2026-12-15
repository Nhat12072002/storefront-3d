import { Skeleton } from "@/components/ui/skeleton";
import { APPEARANCE_REVISION_LIMIT, getAdminAppearance } from "@/server/admin";
import { getFeaturedProducts } from "@/server/catalog";

import { AppearanceEditor } from "./appearance-editor";

/** Product cards in the live preview: enough to judge the cut-outs on their tiles. */
const PREVIEW_PRODUCT_COUNT = 2;

/**
 * The editor with what it starts from: the saved appearance, this staff member's preview draft,
 * the history, and two real product cards for the preview. Checks `appearance.view`
 * (getAdminAppearance), which also says whether the editor is view only, and reads the session and
 * the database, so it renders under the page's <Suspense>.
 */
export async function AppearanceSheet() {
  const [data, products] = await Promise.all([getAdminAppearance(), getFeaturedProducts(PREVIEW_PRODUCT_COUNT)]);
  return (
    <AppearanceEditor
      saved={data.appearance}
      draft={data.draft}
      updatedAt={data.updatedAt}
      updatedBy={data.updatedBy}
      revisions={data.revisions}
      revisionLimit={APPEARANCE_REVISION_LIMIT}
      products={products}
      readOnlyReason={data.readOnlyReason}
    />
  );
}

/** The editor's frame while the session and the saved appearance load. */
export function AppearanceSheetSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_minmax(23rem,29rem)]">
      <div className="flex flex-col gap-8">
        <Skeleton className="h-15 w-full" />
        <Skeleton className="h-11 w-72" />
        <div className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="aspect-[4/3] w-full" />
          ))}
        </div>
      </div>
      <Skeleton className="h-[36rem] w-full" />
    </div>
  );
}
