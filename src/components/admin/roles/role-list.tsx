import { Copy, Plus } from "lucide-react";

import {
  DataTable,
  DataTableSkeleton,
  EmptyState,
  formatCount,
  type DataTableColumn,
} from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders/format";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { can } from "@/domain/access/can";
import { getCurrentStaff, requirePermission } from "@/lib/auth";
import { listStaffRoles } from "@/server/admin/access/roles-read";
import type { StaffRoleSummaryDTO } from "@/types/access";

import { RoleMark, permissionCountLabel } from "./role-format";

/** The role's name and its mark: Fixed with the lock for Owner, Preset for the other presets. */
function RoleCell({ role }: { role: StaffRoleSummaryDTO }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span>{role.name}</span>
      <RoleMark mark={role.mark} />
    </span>
  );
}

/** Every viewer sees these: the skeleton prints them while the list loads. */
const COLUMNS: readonly DataTableColumn<StaffRoleSummaryDTO>[] = [
  { key: "role", header: "Role", cell: (role) => <RoleCell role={role} /> },
  {
    key: "permissions",
    header: "Permissions",
    isNumeric: true,
    cell: (role) => permissionCountLabel(role.permissions.length),
  },
  { key: "members", header: "Members", isNumeric: true, cell: (role) => formatCount(role.memberCount) },
  {
    key: "changed",
    header: "Changed",
    hideBelow: "md",
    className: "type-figure",
    cell: (role) => <time dateTime={role.updatedAt}>{formatOrderDate(role.updatedAt)}</time>,
  },
];

/** "Duplicate": a new role starting as a copy of this one, for a role that may make roles. */
const DUPLICATE_COLUMN: DataTableColumn<StaffRoleSummaryDTO> = {
  key: "actions",
  header: "Actions",
  isInteractive: true,
  cell: (role) => (
    <TextLink href={routes.adminRoleNew(role.id)} variant="quiet" aria-label={`Duplicate ${role.name}`}>
      Duplicate
    </TextLink>
  ),
};

/**
 * Every role: name with its Preset or Fixed mark, how many of the permissions it holds, how many
 * accounts hold it, and when it last changed. Rows open the role's sheet. With roles.manage each row
 * also offers "Duplicate". Reads the session and the roles, so it renders under the page's
 * <Suspense>; it needs `roles.view`.
 */
export async function RoleList() {
  const staff = await requirePermission("roles.view");
  const roles = await listStaffRoles();
  const canManage = can(staff.access, "roles.manage");
  return (
    <DataTable
      caption="Roles"
      columns={canManage ? [...COLUMNS, DUPLICATE_COLUMN] : COLUMNS}
      rows={roles}
      rowKey={(role) => role.id}
      rowHref={(role) => routes.adminRole(role.id)}
      empty={
        <EmptyState
          title="No roles yet"
          description="Roles come with the shop's migration. Run the database migrations, then reload."
        />
      }
    />
  );
}

export function RoleListSkeleton() {
  return <DataTableSkeleton columns={COLUMNS} label="Loading roles" rows={7} />;
}

/**
 * The page header's "New role", for a role that may make one (`roles.manage`), else nothing. It hides
 * itself rather than refusing the page: render it under <Suspense fallback={null}>.
 */
export async function NewRoleLink() {
  const staff = await getCurrentStaff();
  if (!can(staff?.access ?? null, "roles.manage")) return null;
  return (
    <ButtonLink
      href={routes.adminRoleNew()}
      size="sm"
      isMagnetic={false}
      iconStart={<Plus {...ICON_PROPS} className="size-4" />}
    >
      New role
    </ButtonLink>
  );
}

/** The role sheet's "Duplicate", for a role that may make roles. */
export function DuplicateRoleLink({ roleId }: { roleId: string }) {
  return (
    <ButtonLink
      href={routes.adminRoleNew(roleId)}
      variant="secondary"
      size="sm"
      isMagnetic={false}
      iconStart={<Copy {...ICON_PROPS} className="size-4" />}
    >
      Duplicate
    </ButtonLink>
  );
}
