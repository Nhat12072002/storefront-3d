import { DataTable, EmptyState, Panel, StatusBadge, type DataTableColumn } from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders/format";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { getRoleMembers, type RoleMemberDTO, type RoleMembersData } from "@/server/admin/access/users-read";

import { AddMemberButton, RemoveMemberButton } from "./role-member-controls";
import { ACCOUNT_STATUS_LABELS, ACCOUNT_STATUS_TONES } from "./user-format";

export interface RoleMembersProps {
  roleId: string;
  /** Id of the panel's heading. Unique per page instance: "role-<id>-members" by default. */
  id?: string;
  /** The panel's number among the sheet's panels. */
  index?: number;
}

function memberColumns(data: RoleMembersData): DataTableColumn<RoleMemberDTO>[] {
  const columns: DataTableColumn<RoleMemberDTO>[] = [
    {
      key: "member",
      header: "Member",
      className: "whitespace-normal",
      cell: (member) => (
        <span className="flex min-w-0 flex-col">
          <span>{member.name}</span>
          <span className="text-caption font-normal text-fg-muted wrap-anywhere">{member.email}</span>
        </span>
      ),
    },
    {
      key: "assigned",
      header: "Assigned",
      hideBelow: "md",
      className: "type-figure",
      cell: (member) => <time dateTime={member.assignedAt}>{formatOrderDate(member.assignedAt)}</time>,
    },
    {
      key: "assignedBy",
      header: "By",
      hideBelow: "lg",
      cell: (member) => member.assignedBy?.name ?? <span className="text-fg-muted">Set up</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (member) => (
        <StatusBadge tone={ACCOUNT_STATUS_TONES[member.status]}>{ACCOUNT_STATUS_LABELS[member.status]}</StatusBadge>
      ),
    },
  ];
  if (data.canAddMembers) {
    columns.push({
      key: "remove",
      header: "",
      isInteractive: true,
      className: "text-right whitespace-normal",
      cell: (member) =>
        member.remove === "hidden" ? null : (
          <RemoveMemberButton
            roleId={data.roleId}
            roleName={data.roleName}
            member={{ id: member.id, name: member.name }}
            stepUp={member.remove.enabled ? member.remove.stepUp : false}
            blockedReason={member.remove.enabled ? null : member.remove.reason}
          />
        ),
    });
  }
  return columns;
}

function countSentence(count: number): string {
  if (count === 0) return "No account holds this role.";
  return count === 1 ? "1 account holds this role." : `${count} accounts hold this role.`;
}

/**
 * The Members panel of a role's sheet (spec A6), for the roles area to render by path:
 *
 *   <Suspense fallback={<RoleMembersSkeleton />}><RoleMembers roleId={role.id} index={3} /></Suspense>
 *
 * It lists the role's members with when and by whom they were given it, each linked to the account's
 * sheet (`users.view`; without it, the count alone). "Add member" and "Remove" (`users.assign_role`)
 * run the account sheet's role change, with its rules, its password question and its audit row. They
 * do not show for the Owner role unless the actor is an Owner, nor for a role not strictly below the
 * actor (their own included): the panel then says why. A widget of the page: it never refuses, it
 * renders nothing for someone who may not see roles, and reads the session, so render it under
 * <Suspense>.
 */
export async function RoleMembers({ roleId, id = `role-${roleId}-members`, index }: RoleMembersProps) {
  const data = await getRoleMembers(roleId);
  if (!data) return null;
  return (
    <Panel
      title="Members"
      id={id}
      index={index}
      bodyClassName={data.members && data.members.length > 0 ? "p-0 md:p-0" : undefined}
      actions={data.canAddMembers ? <AddMemberButton roleId={data.roleId} roleName={data.roleName} /> : null}
    >
      {data.members === null ? (
        <p className="text-small text-fg-muted">{countSentence(data.count)}</p>
      ) : (
        <DataTable
          caption={`Members of ${data.roleName}`}
          columns={memberColumns(data)}
          rows={data.members}
          rowKey={(member) => member.id}
          rowHref={data.canOpenAccounts ? (member) => routes.adminUser(member.id) : undefined}
          className="mx-0"
          empty={
            <EmptyState
              title="No members yet"
              description={data.canAddMembers ? "Add a member to give an account this role." : "No account holds this role."}
            />
          }
        />
      )}
      {data.readOnlyReason ? (
        <p className={data.members && data.members.length > 0 ? "px-4 py-3 text-caption text-fg-muted md:px-5" : "mt-4 text-caption text-fg-muted"}>
          {data.readOnlyReason}
        </p>
      ) : null}
    </Panel>
  );
}

/** The panel while the session and the members load. */
export function RoleMembersSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-3 border border-line p-4 md:p-5">
      <span className="sr-only">Loading the members</span>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-3 h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  );
}
