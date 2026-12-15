import { notFound } from "next/navigation";

import { FormNotice } from "@/components/account/form-notice";
import { AdminPageHeader, AdminPageHeaderSkeleton, Panel, StatusBadge, type RawSearchParams } from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders/format";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { requirePermission } from "@/lib/auth";
import { USER_CREATED_PARAM, userIdSchema } from "@/lib/validation/admin/users";
import { getAdminUser, type AdminUserSheet } from "@/server/admin/access/users-read";

import { UserActions } from "./user-actions";
import { ACCOUNT_STATUS_LABELS, ACCOUNT_STATUS_TONES, accountName, roleLabel } from "./user-format";
import { AccessPanel, AccountPanel, CustomerPanel, RecentChangesPanel, SessionsPanel, searchHref } from "./user-panels";

/**
 * Who on the left (the account, its access), what can be done on the right (sessions, the shopper
 * side, the actions), one column on phones and tablets; the access log runs the full width under both.
 */
const COLUMNS_CLASSES = "grid items-start gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(20rem,5fr)] xl:gap-8";
const COLUMN_CLASSES = "flex min-w-0 flex-col gap-6 xl:gap-8";

function hasAnyAction(user: AdminUserSheet): boolean {
  return Object.values(user.actions).some((state) => state !== "hidden");
}

/** Panels in the order they show, each numbered by its place among those that show. */
function panelIndexes(user: AdminUserSheet) {
  let next = 0;
  const take = (shows: boolean) => (shows ? ++next : 0);
  return {
    account: take(true),
    access: take(true),
    sessions: take(true),
    customer: take(true),
    actions: take(hasAnyAction(user)),
    recent: take(user.recentEvents !== null),
  };
}

/** "Lan Tran was created" with a typed password: the sheet says what happens next. */
function CreatedNotice() {
  return (
    <FormNotice tone="success" className="mb-8">
      The account is created. Hand the password over yourself: no email is sent. They must choose their own password at
      the first sign-in.
    </FormNotice>
  );
}

/**
 * One account (`users.view`): who it is, what it may do, where it is signed in, what it ordered, the
 * access changes about it (`audit.view`) and the actions the actor's role allows on it. Reads the
 * session, the id and the account, so it renders under the page's <Suspense>. An unknown id is the
 * admin's not-found page.
 */
export async function UserSheet({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  await requirePermission("users.view");
  const { userId } = await params;
  const id = userIdSchema.safeParse(userId);
  const user = id.success ? await getAdminUser(id.data) : null;
  if (!user) notFound();

  const isJustCreated = (await searchParams)[USER_CREATED_PARAM] === "1";
  const name = accountName(user);
  const idPrefix = `user-${user.id}`;
  const index = panelIndexes(user);
  const actionsFocusId = `${idPrefix}-actions-body`;
  return (
    <>
      <AdminPageHeader
        section="users"
        crumbs={[{ label: name }]}
        title={name}
        meta={<StatusBadge tone={ACCOUNT_STATUS_TONES[user.status]}>{ACCOUNT_STATUS_LABELS[user.status]}</StatusBadge>}
        lead={
          <>
            <span className="wrap-anywhere">{user.email}</span> · {roleLabel(user.role)} · joined{" "}
            <time dateTime={user.createdAt}>{formatOrderDate(user.createdAt)}</time>
          </>
        }
      />
      {isJustCreated ? <CreatedNotice /> : null}
      <div className="flex flex-col gap-8 lg:gap-10">
        <div className={COLUMNS_CLASSES}>
          <div className={COLUMN_CLASSES}>
            <AccountPanel user={user} id={`${idPrefix}-account`} index={index.account} />
            <AccessPanel user={user} id={`${idPrefix}-access`} index={index.access} />
          </div>
          <div className={COLUMN_CLASSES}>
            <SessionsPanel user={user} id={`${idPrefix}-sessions`} index={index.sessions} />
            <CustomerPanel user={user} id={`${idPrefix}-customer`} index={index.customer} />
            {index.actions ? (
              <Panel title="Actions" id={`${idPrefix}-actions`} index={index.actions}>
                <div id={actionsFocusId} tabIndex={-1} className="focus-visible:outline-offset-4">
                  <UserActions
                    userId={user.id}
                    name={name}
                    firstName={user.firstName}
                    email={user.email}
                    actions={user.actions}
                    roleChoices={user.roleChoices}
                    currentRoleId={user.role?.id ?? null}
                    orderCount={user.orderCount}
                    reviewCount={user.reviewCount}
                    keptLinks={{
                      newsletter: user.canOpenNewsletter ? searchHref(routes.adminNewsletter(), user.email) : null,
                      messages: user.canOpenMessages ? searchHref(routes.adminMessages(), user.email) : null,
                    }}
                    focusId={actionsFocusId}
                  />
                </div>
              </Panel>
            ) : null}
          </div>
        </div>
        {index.recent ? <RecentChangesPanel user={user} id={`${idPrefix}-recent`} index={index.recent} /> : null}
      </div>
    </>
  );
}

function PanelFrameSkeleton({ lines }: { lines: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 border border-line p-4 md:p-5">
      <Skeleton className="h-3 w-24" />
      {Array.from({ length: lines }, (_, line) => (
        <Skeleton key={line} className={line === 0 ? "mt-3 h-4 w-full" : "h-4 w-4/5"} />
      ))}
    </div>
  );
}

/** The sheet while it loads: the trail back to the list at once, then the panels' frames. */
export function UserSheetSkeleton() {
  return (
    <>
      <AdminPageHeaderSkeleton section="users" hasLead />
      <div role="status" className={COLUMNS_CLASSES}>
        <span className="sr-only">Loading the account</span>
        <div className={COLUMN_CLASSES}>
          <PanelFrameSkeleton lines={5} />
          <PanelFrameSkeleton lines={6} />
        </div>
        <div className={COLUMN_CLASSES}>
          <PanelFrameSkeleton lines={2} />
          <PanelFrameSkeleton lines={1} />
        </div>
      </div>
    </>
  );
}
