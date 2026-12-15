import type { RawSearchParams } from "@/components/admin/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth";
import { getUserFormOptions } from "@/server/admin/access/users-read";

import { NewAccountForm } from "./new-account-form";

/** `?roleId=`: the role just made from this form's "New role", preselected when the actor may hand it out. */
const ROLE_ID_PARAM = "roleId";

function firstValue(value: string | string[] | undefined): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  return first ? first : null;
}

/**
 * The add-account form (`users.create`) with the roles the actor may hand out. Reads the session and
 * the roles, so it renders under the page's <Suspense>.
 */
export async function NewAccount({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePermission("users.create");
  const roleId = firstValue((await searchParams)[ROLE_ID_PARAM]);
  const options = await getUserFormOptions(roleId);
  return <NewAccountForm options={options} />;
}

/** Fields per section of the form: person, access, password. */
const FORM_SKELETON_FIELDS = [3, 2, 2] as const;

/** The form's sections in outline while the session and the roles load. */
export function NewAccountSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading the form</span>
      <div aria-hidden="true" className="flex flex-col gap-10 xl:gap-12">
        {FORM_SKELETON_FIELDS.map((fields, section) => (
          <div key={section} className="grid gap-x-gutter gap-y-6 border-t border-line pt-6 xl:grid-cols-12 xl:pt-8">
            <div className="flex flex-col gap-3 xl:col-span-4">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-4 w-56 max-w-full" />
            </div>
            <div className="flex flex-col gap-6 xl:col-span-8">
              {Array.from({ length: fields }, (_, field) => (
                <div key={field} className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
