import { Lock, Plus } from "lucide-react";

import {
  AdminListSkeleton,
  DataTable,
  EmptyState,
  FilterBar,
  formatCount,
  ListFooter,
  StatGrid,
  StatGridSkeleton,
  StatTile,
  StatusBadge,
  type CountNoun,
  type DataTableColumn,
  type FilterSelect,
  type RawSearchParams,
} from "@/components/admin/kit";
import { formatOrderDate, formatOrderDateTime } from "@/components/orders/format";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { can } from "@/domain/access/can";
import { getCurrentStaff, requirePermission } from "@/lib/auth";
import { USER_LIST, type UserListQuery } from "@/lib/validation/admin/users";
import {
  getUserFigures,
  listAdminUsers,
  listUserRoleFilterOptions,
  type RoleFilterOption,
} from "@/server/admin/access/users-read";
import type { AdminUserRowDTO } from "@/types/access";

import { ACCOUNT_STATUS_LABELS, ACCOUNT_STATUS_TONES, accountName, relativeDaysAgo, roleLabel } from "./user-format";

const ACCOUNT_NOUN: CountNoun = { one: "account", other: "accounts" };
/** Five figures sit in one row from xl. */
const FIGURE_GRID_CLASSES = "mb-10 lg:mb-12 xl:grid-cols-5";

type UserFilterName = "role" | "status" | "signedIn";

function selectsFor(roles: readonly RoleFilterOption[]): FilterSelect<UserFilterName>[] {
  return [
    {
      name: "role",
      label: "Role",
      allLabel: "Everyone",
      options: [
        { value: "customers", label: "Customers" },
        { value: "staff", label: "Staff" },
        ...roles.map((role) => ({ value: role.id, label: role.name })),
      ],
    },
    {
      name: "status",
      label: "Status",
      allLabel: "Any status",
      options: [
        { value: "active", label: ACCOUNT_STATUS_LABELS.active },
        { value: "disabled", label: ACCOUNT_STATUS_LABELS.disabled },
        { value: "password_due", label: ACCOUNT_STATUS_LABELS.password_due },
      ],
    },
    {
      name: "signedIn",
      label: "Signed in",
      allLabel: "Any time",
      options: [
        { value: "7d", label: "Last 7 days" },
        { value: "30d", label: "Last 30 days" },
        { value: "never", label: "Never" },
      ],
    },
  ];
}

/** The Owner role carries a lock: it holds every permission and nobody can change it. */
function RoleCell({ user }: { user: AdminUserRowDTO }) {
  if (!user.role) return <span className="text-fg-muted">{roleLabel(null)}</span>;
  if (!user.role.isOwner) return <>{user.role.name}</>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Lock {...ICON_PROPS} className="size-3.5 text-fg-muted" />
      {user.role.name}
    </span>
  );
}

function columnsAt(now: Date): DataTableColumn<AdminUserRowDTO>[] {
  return [
    {
      key: "account",
      header: "Account",
      sortKey: "name",
      className: "whitespace-normal",
      cell: (user) => (
        <span className="flex min-w-0 flex-col">
          <span>{accountName(user)}</span>
          <span className="text-caption font-normal text-fg-muted wrap-anywhere">{user.email}</span>
        </span>
      ),
    },
    { key: "role", header: "Role", cell: (user) => <RoleCell user={user} /> },
    {
      key: "status",
      header: "Status",
      cell: (user) => <StatusBadge tone={ACCOUNT_STATUS_TONES[user.status]}>{ACCOUNT_STATUS_LABELS[user.status]}</StatusBadge>,
    },
    {
      key: "lastSignIn",
      header: "Last sign-in",
      sortKey: "lastSignIn",
      hideBelow: "md",
      cell: (user) =>
        user.lastSignInAt ? (
          <time dateTime={user.lastSignInAt} title={formatOrderDateTime(user.lastSignInAt)}>
            {relativeDaysAgo(user.lastSignInAt, now)}
          </time>
        ) : (
          <span className="text-fg-muted">Never</span>
        ),
    },
    {
      key: "joined",
      header: "Joined",
      sortKey: "joined",
      hideBelow: "lg",
      className: "type-figure",
      cell: (user) => <time dateTime={user.createdAt}>{formatOrderDate(user.createdAt)}</time>,
    },
  ];
}

/** The skeleton's columns: the table's, without the clock. */
const SKELETON_COLUMNS = columnsAt(new Date(0));

function UsersEmpty({ query }: { query: UserListQuery }) {
  if (!USER_LIST.isFiltered(query)) {
    return <EmptyState title="No accounts yet" description="Accounts appear here as people sign up or staff are added." />;
  }
  return (
    <EmptyState
      title="No accounts match these filters"
      description="Try another name or email, or clear the filters to see everyone."
      action={
        <TextLink href={USER_LIST.resetHref(query)} variant="standalone">
          Clear all filters
        </TextLink>
      }
    />
  );
}

/**
 * Every account, customers and staff (`users.view`): search by name or email, role, status and
 * sign-in filters, sorts by joining date, last sign-in and name, all bound to the URL. Reads the
 * session and the accounts, so it renders under the page's <Suspense>.
 */
export async function UserList({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePermission("users.view");
  const query = USER_LIST.parse(await searchParams);
  const [result, roles] = await Promise.all([listAdminUsers(query), listUserRoleFilterOptions()]);
  const selects = selectsFor(roles);
  return (
    <>
      <FilterBar
        list={USER_LIST}
        query={query}
        label="Filter accounts"
        search={{ label: "Search accounts", placeholder: "Name or email" }}
        selects={selects}
        total={result.total}
        noun={ACCOUNT_NOUN}
      />
      <DataTable
        caption="Accounts"
        columns={columnsAt(new Date())}
        rows={result.items}
        rowKey={(user) => user.id}
        rowHref={(user) => routes.adminUser(user.id)}
        sort={USER_LIST.tableSort(query)}
        empty={<UsersEmpty query={query} />}
      />
      <ListFooter list={USER_LIST} query={query} result={result} noun={ACCOUNT_NOUN} />
    </>
  );
}

export function UserListSkeleton() {
  return <AdminListSkeleton columns={SKELETON_COLUMNS} label="Loading accounts" selects={3} />;
}

/** The figures above the list (`users.view`). */
export async function UserFigures() {
  await requirePermission("users.view");
  const figures = await getUserFigures();
  const recent = `Last ${figures.recentDays} days`;
  return (
    <StatGrid label="Account figures" columns={4} className={FIGURE_GRID_CLASSES}>
      <StatTile label="Accounts" value={formatCount(figures.accounts)} note="Customers and staff." />
      <StatTile label="Staff" value={formatCount(figures.staff)} note="Accounts with a staff role." />
      <StatTile label="Signed in" value={formatCount(figures.signedInRecently)} note={`${recent}.`} />
      <StatTile label="Joined" value={formatCount(figures.joinedRecently)} note={`${recent}.`} />
      <StatTile label="Disabled" value={formatCount(figures.disabled)} note="Cannot sign in." />
    </StatGrid>
  );
}

export function UserFiguresSkeleton() {
  return <StatGridSkeleton tiles={5} columns={4} className={FIGURE_GRID_CLASSES} />;
}

/** "New account", for a role that may create one (`users.create`). Render under <Suspense fallback={null}>. */
export async function NewAccountLink() {
  const staff = await getCurrentStaff();
  if (!can(staff?.access ?? null, "users.create")) return null;
  return (
    <ButtonLink
      href={routes.adminUserNew()}
      size="sm"
      isMagnetic={false}
      iconStart={<Plus {...ICON_PROPS} className="size-4" />}
    >
      New account
    </ButtonLink>
  );
}
