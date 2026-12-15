import { ChevronDown, Lock } from "lucide-react";
import type { ReactNode } from "react";

import { AuditEventDetails } from "@/components/admin/audit/audit-event-details";
import { DefinitionList, LIST_PARAMS, Panel, StatusBadge } from "@/components/admin/kit";
import { formatOrderDate, formatOrderDateTime } from "@/components/orders/format";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { AUDIT_LIST } from "@/lib/validation/admin/audit";
import type { AdminUserSheet } from "@/server/admin/access/users-read";

import { ACCOUNT_STATUS_LABELS, ACCOUNT_STATUS_TONES, passwordStateLabel, roleLabel } from "./user-format";

/** The props every panel of the sheet takes: its heading id (unique per page instance) and its number. */
interface SheetPanelProps {
  user: AdminUserSheet;
  id: string;
  index: number;
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-fg-muted">{children}</span>;
}

function DateTime({ iso, isDateOnly = false }: { iso: string; isDateOnly?: boolean }) {
  return <time dateTime={iso}>{isDateOnly ? formatOrderDate(iso) : formatOrderDateTime(iso)}</time>;
}

/** A list searched by `text` (an email): the orders, subscribers or messages kept under it. */
export function searchHref(listPath: string, text: string): string {
  return `${listPath}?${new URLSearchParams({ [LIST_PARAMS.q]: text })}`;
}

/** The empty state of a panel: one quiet sentence, in the dashed line of what is not there. */
function NothingYet({ children }: { children: ReactNode }) {
  return <p className="border border-dashed border-line-strong px-4 py-6 text-small text-fg-muted">{children}</p>;
}

export function AccountPanel({ user, id, index }: SheetPanelProps) {
  return (
    <Panel title="Account" id={id} index={index}>
      <DefinitionList
        items={[
          { term: "Email", value: <span className="wrap-anywhere">{user.email}</span> },
          { term: "Phone", value: user.phone ?? <Muted>Not given</Muted>, isFigure: user.phone !== null },
          { term: "Joined", value: <DateTime iso={user.createdAt} isDateOnly />, isFigure: true },
          {
            term: "Last sign-in",
            value: user.lastSignInAt ? <DateTime iso={user.lastSignInAt} /> : <Muted>Never</Muted>,
            isFigure: user.lastSignInAt !== null,
          },
          { term: "Newsletter", value: user.marketingOptIn ? "Opted in" : <Muted>Not opted in</Muted> },
        ]}
      />
    </Panel>
  );
}

function RoleValue({ user }: { user: AdminUserSheet }) {
  const role = user.role;
  if (!role) return <Muted>{roleLabel(null)}: no staff role</Muted>;
  const name = role.isOwner ? (
    <span className="inline-flex items-center gap-1.5">
      <Lock {...ICON_PROPS} className="size-3.5 text-fg-muted" />
      {role.name}
    </span>
  ) : (
    role.name
  );
  if (!user.canOpenRole) return <>{name}</>;
  return (
    <TextLink href={routes.adminRole(role.id)} variant="inline">
      {name}
    </TextLink>
  );
}

/**
 * The account's access: its role (linked to the role's sheet with roles.view), what the role lets it
 * do area by area, who gave it and when, its status and whose password it holds.
 */
export function AccessPanel({ user, id, index }: SheetPanelProps) {
  const { access } = user;
  const items = [
    { term: "Role", value: <RoleValue user={user} /> },
    ...(access
      ? [
          {
            term: "Assigned",
            value: (
              <>
                <DateTime iso={access.assignedAt} isDateOnly />
                {access.assignedBy ? ` by ${access.assignedBy.name}` : null}
              </>
            ),
          },
        ]
      : []),
    {
      term: "Status",
      value: <StatusBadge tone={ACCOUNT_STATUS_TONES[user.status]}>{ACCOUNT_STATUS_LABELS[user.status]}</StatusBadge>,
    },
    { term: "Password", value: passwordStateLabel(user.passwordChangeRequired) },
  ];
  return (
    <Panel title="Access" id={id} index={index}>
      <div className="flex flex-col gap-5">
        <DefinitionList items={items} />
        {access ? (
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <p className="type-label text-fg-muted">
              <span className="type-figure text-fg">{access.description.countLabel}</span> permissions
            </p>
            <ul className="flex flex-col gap-2">
              {access.description.areas.map((area) => (
                <li key={area.area} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 text-small">
                  <span className="type-figure text-fg-muted">{area.number}</span>
                  <span>
                    <span className="font-medium text-fg">{area.label}</span>
                    <span className="text-fg-muted"> — {area.summary}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

/** How many browsers hold a live session, and when one was last used. Never which, never from where. */
export function SessionsPanel({ user, id, index }: SheetPanelProps) {
  const { sessions } = user;
  return (
    <Panel title="Sessions" id={id} index={index}>
      <DefinitionList
        items={[
          { term: "Signed in on", value: sessions.active === 1 ? "1 device" : `${sessions.active} devices`, isFigure: true },
          {
            term: "Last seen",
            value: sessions.lastSeenAt ? <DateTime iso={sessions.lastSeenAt} /> : <Muted>Not signed in</Muted>,
            isFigure: sessions.lastSeenAt !== null,
          },
        ]}
      />
    </Panel>
  );
}

/** What the account did as a shopper: its orders, linked into the areas the actor may open. */
export function CustomerPanel({ user, id, index }: SheetPanelProps) {
  const orders = user.orderCount === 1 ? "1 order" : `${user.orderCount} orders`;
  let link: ReactNode = null;
  if (user.canOpenCustomer) {
    link = (
      <TextLink href={routes.adminCustomer(user.id)} variant="quiet" className="px-2 text-small">
        Customer sheet
      </TextLink>
    );
  } else if (user.canOpenOrders && user.orderCount > 0) {
    link = (
      <TextLink href={searchHref(routes.adminOrders(), user.email)} variant="quiet" className="px-2 text-small">
        Search orders
      </TextLink>
    );
  }
  return (
    <Panel title="As a customer" id={id} index={index} actions={link}>
      <DefinitionList items={[{ term: "Orders", value: orders, isFigure: true }]} />
    </Panel>
  );
}

/**
 * The last access changes about this account (audit.view), newest first, each opening the details the
 * audit log shows for it (native <details>: keyboard and no-JavaScript friendly), and the way to the
 * full log, searched for the account's email.
 */
export function RecentChangesPanel({ user, id, index }: SheetPanelProps) {
  const events = user.recentEvents ?? [];
  return (
    <Panel
      title="Recent access changes"
      id={id}
      index={index}
      actions={
        <TextLink href={AUDIT_LIST.href(AUDIT_LIST.parse({}), { q: user.email })} variant="quiet" className="px-2 text-small">
          See all
        </TextLink>
      }
    >
      {events.length === 0 ? (
        <NothingYet>No access change recorded for this account.</NothingYet>
      ) : (
        <ol className="flex flex-col divide-y divide-line">
          {events.map((event) => (
            <li key={event.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-4">
              <span className="shrink-0 type-figure text-caption text-fg-muted sm:w-44">
                <DateTime iso={event.createdAt} />
              </span>
              <details className="group/event min-w-0 flex-1 text-small text-fg">
                <summary className="-my-2 flex min-h-11 cursor-pointer list-none items-start gap-2 py-2 transition-colors duration-base hover:text-accent [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">
                    {event.summary}
                    <span className="text-fg-muted">
                      {" "}
                      — {event.actor.name}
                      {event.actor.roleName ? `, ${event.actor.roleName}` : ""}
                    </span>
                    {event.outcome === "refused" ? (
                      <StatusBadge tone="error" className="ml-2">
                        Refused
                      </StatusBadge>
                    ) : null}
                  </span>
                  <ChevronDown
                    {...ICON_PROPS}
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-fg-muted transition-transform duration-base group-open/event:rotate-180"
                  />
                </summary>
                <div className="pt-4 pb-1">
                  <AuditEventDetails event={event} />
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
