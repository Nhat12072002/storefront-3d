import { Trash2 } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { createRoleAction, deleteRoleAction, updateRoleAction } from "@/actions/admin/roles";
import { FormNotice } from "@/components/account/form-notice";
import { AdminPageHeader, AdminPageHeaderSkeleton, ConfirmDialog, ViewOnlyNote } from "@/components/admin/kit";
import { RoleMembers, RoleMembersSkeleton } from "@/components/admin/users/role-members";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { joinWords } from "@/domain/access/summaries";
import { requirePermission } from "@/lib/auth";
import { parseNewRoleSearch } from "@/lib/validation/admin/roles";
import { getRoleDraft, getStaffRole, type RoleDeleteState } from "@/server/admin/access/roles-read";
import type { StaffRoleDetailDTO } from "@/types/access";

import { RoleEditor } from "./role-editor";
import { RoleMark } from "./role-format";
import { DuplicateRoleLink } from "./role-list";
import { RolePermissionsView } from "./role-permissions";

/** "Delete" in the header: the dialog when the rules allow it, else the button shown off with the reason. */
function DeleteRole({ role, state }: { role: StaffRoleDetailDTO; state: Exclude<RoleDeleteState, "hidden"> }) {
  const reasonId = `role-${role.id}-delete-reason`;
  const isPreset = role.mark === "preset";
  return (
    <>
      <ConfirmDialog
        triggerLabel="Delete"
        triggerIcon={<Trash2 {...ICON_PROPS} className="size-4" />}
        isTriggerDisabled={!state.enabled}
        triggerDescribedBy={state.enabled ? undefined : reasonId}
        title={`Delete ${role.name}?`}
        description={
          isPreset
            ? "No account holds it, so only the role goes. It is a preset: the staff seed puts it back if it runs again."
            : "No account holds it, so only the role goes. This cannot be undone."
        }
        confirmLabel="Delete role"
        confirmVariant="danger"
        action={deleteRoleAction.bind(null, role.id, role.version)}
        redirectTo={routes.adminRoles()}
      />
      {state.enabled ? null : (
        <p id={reasonId} className="w-full max-w-[36ch] text-caption text-fg-muted md:w-auto">
          {state.reason}
        </p>
      )}
    </>
  );
}

function HeaderActions({ role, canDuplicate, deleteState }: { role: StaffRoleDetailDTO; canDuplicate: boolean; deleteState: RoleDeleteState }) {
  if (!canDuplicate && deleteState === "hidden") return null;
  return (
    <>
      {canDuplicate ? <DuplicateRoleLink roleId={role.id} /> : null}
      {deleteState === "hidden" ? null : <DeleteRole role={role} state={deleteState} />}
    </>
  );
}

/**
 * One role: its name, mark and description in the header with Duplicate and Delete, then the
 * permissions, then the accounts that hold it. Reads the session, the id and the role, so it renders
 * under the page's <Suspense>; an unknown id is the admin's not-found page. It needs `roles.view`. The
 * sheet is editable only for a role the actor may change (roles.manage, not their own, strictly below
 * them, never Owner); otherwise it shows the same permissions read-only, with the reason on top.
 */
export async function RoleSheet({ params }: { params: Promise<{ roleId: string }> }) {
  await requirePermission("roles.view");
  const { roleId } = await params;
  const sheet = await getStaffRole(roleId);
  if (!sheet) notFound();

  const { role, editor } = sheet;
  const idPrefix = `role-${role.id}`;
  return (
    <>
      <AdminPageHeader
        section="roles"
        crumbs={[{ label: role.name }]}
        title={role.name}
        meta={<RoleMark mark={role.mark} />}
        lead={role.description || "No description yet."}
        actions={<HeaderActions role={role} canDuplicate={sheet.canDuplicate} deleteState={sheet.delete} />}
      />
      <div className="flex flex-col gap-10 lg:gap-12">
        {role.readOnlyReason ? <ViewOnlyNote>{role.readOnlyReason}</ViewOnlyNote> : null}
        {editor ? (
          <RoleEditor
            action={updateRoleAction.bind(null, role.id)}
            isNew={false}
            stored={{ name: role.name, description: role.description, permissions: role.permissions }}
            version={role.version}
            grantable={editor.grantable}
            mustStayBelow={editor.mustStayBelow}
            memberCount={role.memberCount}
            idPrefix={idPrefix}
            saveLabel="Save role"
            cancelHref={routes.adminRoles()}
          />
        ) : (
          <RolePermissionsView permissions={role.permissions} idPrefix={idPrefix} index={1} />
        )}
        <Suspense fallback={<RoleMembersSkeleton />}>
          <RoleMembers roleId={role.id} id={`${idPrefix}-members`} />
        </Suspense>
      </div>
    </>
  );
}

/**
 * The new-role form (`roles.manage`): blank, or a copy of `?from=<id>` ("Duplicate") with the keys
 * the actor may grant. Opened from the add-account form (`?returnTo=new-account`), creating the role
 * goes back there with it chosen. Reads the session and the source role; the page's header is static.
 */
export async function NewRoleForm({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("roles.manage");
  const search = parseNewRoleSearch(await searchParams);
  const draft = await getRoleDraft(search.fromRoleId);
  const backHref = search.returnTo ? routes.adminUserNew() : routes.adminRoles();
  return (
    <div className="flex flex-col gap-10 lg:gap-12">
      {draft.from || search.returnTo ? (
        <div className="flex flex-col gap-3">
          {draft.from ? (
            <p className="text-small text-fg-muted">
              A copy of {draft.from.name}, with its description and permissions. {draft.from.name} itself does not change.
            </p>
          ) : null}
          {draft.leftOut.length > 0 ? (
            <FormNotice tone="warning">
              Left out, because they are not in your own access: {joinWords(draft.leftOut)}.
            </FormNotice>
          ) : null}
          {search.returnTo ? (
            <p className="text-small text-fg-muted">Creating the role takes you back to the new account, with this role chosen.</p>
          ) : null}
        </div>
      ) : null}
      <RoleEditor
        action={createRoleAction}
        isNew
        stored={{ name: draft.name, description: draft.description, permissions: draft.permissions }}
        version={0}
        fromRoleId={draft.from?.id ?? null}
        returnTo={search.returnTo}
        grantable={draft.editor.grantable}
        mustStayBelow={draft.editor.mustStayBelow}
        memberCount={0}
        idPrefix="role-new"
        saveLabel="Create role"
        cancelHref={backHref}
      />
    </div>
  );
}

/** Fields of the form's first section, then rows of the permissions. */
function EditorSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-10 xl:gap-12">
      <div className="grid gap-x-gutter gap-y-6 border-t border-line pt-6 xl:grid-cols-12 xl:pt-8">
        <div className="flex flex-col gap-3 xl:col-span-4">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-3.5 w-56 max-w-full" />
        </div>
        <div className="flex flex-col gap-6 xl:col-span-8">
          {[0, 1].map((field) => (
            <div key={field} className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-13 w-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-x-gutter gap-y-6 border-t border-line pt-6 xl:grid-cols-12 xl:pt-8">
        <div className="flex flex-col gap-3 xl:col-span-4">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-40 w-full" />
        </div>
        <div className="flex flex-col gap-4 xl:col-span-8">
          <Skeleton className="h-11 w-52" />
          {Array.from({ length: 6 }, (_, row) => (
            <Skeleton key={row} className="h-11 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** The new-role form while the session and the source role are read. */
export function RoleFormSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading the form</span>
      <EditorSkeleton />
    </div>
  );
}

/** The role page while it loads: the trail back to the list at once, then the sheet in outline. */
export function RoleSheetSkeleton() {
  return (
    <>
      <AdminPageHeaderSkeleton section="roles" hasLead />
      <div role="status">
        <span className="sr-only">Loading the role</span>
        <EditorSkeleton />
      </div>
    </>
  );
}
