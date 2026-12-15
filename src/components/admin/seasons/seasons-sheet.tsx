import { Skeleton } from "@/components/ui/skeleton";
import { getAdminSeasons } from "@/server/admin";

import { SeasonsEditor } from "./seasons-editor";

/**
 * The seasons editor with what it starts from: the saved seasons, the saved appearance (each
 * season's ink and accent are fitted to it) and the server's clock. Checks `seasons.view`
 * (getAdminSeasons), which also says whether the editor is view only, and reads the database, so
 * it renders under the page's <Suspense>.
 */
export async function SeasonsSheet() {
  const data = await getAdminSeasons();
  return (
    <SeasonsEditor
      saved={data.settings}
      appearance={data.appearance}
      updatedAt={data.updatedAt}
      updatedBy={data.updatedBy}
      now={data.now}
      readOnlyReason={data.readOnlyReason}
    />
  );
}

/** The editor's frame while the session and the saved seasons load. */
export function SeasonsSheetSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-14">
      <div className="grid gap-x-14 gap-y-12 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-10">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
      <div className="flex flex-col gap-3">
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} className="h-20 w-full" />
        ))}
      </div>
    </div>
  );
}
