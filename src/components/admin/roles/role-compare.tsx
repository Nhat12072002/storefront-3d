import { Check } from "lucide-react";

import { ScrollFrame } from "@/components/admin/kit";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { requirePermission } from "@/lib/auth";
import { getRoleComparison } from "@/server/admin/access/roles-read";

import { SensitivityLabels, permissionCountLabel } from "./role-format";

const HEADING_ID = "roles-compare";
const CELL_CLASSES = "px-3 py-2.5 align-middle";
/** The permission column stays in view while the roles scroll sideways. */
const STICKY_CLASSES = "sticky left-0 z-raised bg-ground";

function CompareHeading() {
  return (
    <div className="flex flex-col gap-2">
      <h2 id={HEADING_ID} className="text-title-sm">
        Compare roles
      </h2>
      <p className="max-w-[64ch] text-small text-fg-muted">
        Every permission, area by area, against every role. To change a role, open it from the list above.
      </p>
    </div>
  );
}

/**
 * Below the list: a ruled grid of the 42 permissions (rows, in the matrix's numbered areas) by the
 * roles (columns), ticked where a role holds one. Read-only. Reads the session and the roles, so it
 * renders under its own <Suspense>; it needs `roles.view`.
 */
export async function RoleComparisonGrid() {
  await requirePermission("roles.view");
  const { roles, areas } = await getRoleComparison();
  if (roles.length === 0) return null;
  return (
    <section aria-labelledby={HEADING_ID} className="mt-14 flex flex-col gap-6 lg:mt-16">
      <CompareHeading />
      <ScrollFrame label="Compare roles" className="-mx-3">
        <table className="w-full border-collapse text-small">
          <caption className="sr-only">Permissions held by each role</caption>
          <thead>
            <tr className="border-b border-line-strong">
              <th scope="col" className={`${CELL_CLASSES} ${STICKY_CLASSES} h-11 text-left type-label font-normal text-fg-muted`}>
                Permission
              </th>
              {roles.map((role) => (
                <th key={role.id} scope="col" className={`${CELL_CLASSES} min-w-24 text-center align-bottom font-normal`}>
                  <span className="block text-small font-medium whitespace-nowrap text-fg">{role.name}</span>
                  <span className="block type-label type-figure text-fg-muted">{permissionCountLabel(role.count)}</span>
                </th>
              ))}
            </tr>
          </thead>
          {areas.map((area) => (
            <tbody key={area.area}>
              <tr className="border-b border-line">
                <th
                  scope="colgroup"
                  colSpan={roles.length + 1}
                  className={`${CELL_CLASSES} pt-5 text-left type-label font-normal text-fg-muted`}
                >
                  <span className="type-figure text-fg">{area.number}</span>
                  <span aria-hidden="true"> — </span>
                  {area.label}
                </th>
              </tr>
              {area.keys.map((key) => (
                <tr key={key.key} className="border-b border-line transition-colors duration-base hover:bg-fg/4">
                  <th scope="row" className={`${CELL_CLASSES} ${STICKY_CLASSES} text-left font-normal`}>
                    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="whitespace-nowrap text-fg">{key.label}</span>
                      <SensitivityLabels sensitivity={key.sensitivity} />
                    </span>
                  </th>
                  {key.heldBy.map((isHeld, index) => (
                    <td key={roles[index]?.id ?? index} className={`${CELL_CLASSES} text-center`}>
                      {isHeld ? (
                        <>
                          <Check {...ICON_PROPS} className="mx-auto size-4 text-accent" />
                          <VisuallyHidden>Held</VisuallyHidden>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true" className="text-fg-muted">
                            ·
                          </span>
                          <VisuallyHidden>Not held</VisuallyHidden>
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </ScrollFrame>
    </section>
  );
}

/** The grid while it loads: the heading, and a few ruled rows. */
export function RoleComparisonSkeleton() {
  return (
    <section aria-labelledby={HEADING_ID} className="mt-14 flex flex-col gap-6 lg:mt-16">
      <CompareHeading />
      <div role="status" className="flex flex-col">
        <VisuallyHidden>Loading the comparison</VisuallyHidden>
        {Array.from({ length: 6 }, (_, row) => (
          <div key={row} aria-hidden="true" className="flex items-center gap-6 border-b border-line py-3">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3.5 flex-1" />
          </div>
        ))}
      </div>
    </section>
  );
}
