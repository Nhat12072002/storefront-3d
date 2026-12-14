import { ChevronDown } from "lucide-react";

import {
  AdminListSkeleton,
  DataTable,
  EmptyState,
  ListFooter,
  StatusBadge,
  type DataTableColumn,
  type RawSearchParams,
} from "@/components/admin/kit";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { requirePermission } from "@/lib/auth";
import { AUDIT_LIST, auditDateRangeError, type AuditListQuery } from "@/lib/validation/admin/audit";
import { listAccessEvents, type AuditLinks } from "@/server/admin/access/audit-read";
import type { AccessEventDTO } from "@/types/access";

import { AuditEventDetails } from "./audit-event-details";
import { AUDIT_EVENT_NOUN, AuditFilterBar } from "./audit-filter-bar";
import {
  AUDIT_OUTCOME_LABELS,
  AUDIT_OUTCOME_TONES,
  formatAuditDate,
  formatAuditTime,
  formatRelativeTime,
} from "./audit-format";

/** What the cells need besides the row: the moment "3 hours ago" counts from, and the links allowed. */
interface AuditCellContext {
  now: Date;
  links: AuditLinks;
}

/**
 * Every cell starts at the top: an opened row grows downwards under its sentence, and its neighbours
 * stay level with the sentence instead of floating to the middle.
 */
const TOP = "align-top";

/** The page the target opens, when it still exists and the role may open it; else none. */
function targetHref(target: AccessEventDTO["target"], links: AuditLinks): string | null {
  if (!target.exists || target.id === null) return null;
  if (target.type === "user" && links.accounts) return routes.adminUser(target.id);
  if (target.type === "role" && links.roles) return routes.adminRole(target.id);
  return null;
}

/** Under the target's name: its email, "Deleted" once it is gone, or what an export took. */
function targetNote(target: AccessEventDTO["target"]): string | null {
  if (target.type === "export") return "Export";
  if (!target.exists) return "Deleted";
  return target.email;
}

/** Under the actor's name: the role they held then; nothing for the migration, the seed or a script. */
function actorNote(actor: AccessEventDTO["actor"]): string | null {
  if (actor.roleName) return actor.roleName;
  return actor.id ? "No staff role" : null;
}

function WhenCell({ event, now }: { event: AccessEventDTO; now: Date }) {
  return (
    <time dateTime={event.createdAt} title={formatRelativeTime(event.createdAt, now)} className="flex flex-col">
      <span>{formatAuditDate(event.createdAt)}</span>
      <span className="type-figure text-caption text-fg-muted">{formatAuditTime(event.createdAt)}</span>
    </time>
  );
}

function PersonCell({ name, note, href }: { name: string; note: string | null; href?: string | null }) {
  return (
    <span className="flex max-w-60 flex-col">
      {href ? (
        <TextLink href={href} className="truncate">
          {name}
        </TextLink>
      ) : (
        <span className="truncate text-fg">{name}</span>
      )}
      {note ? (
        <span title={note} className="truncate text-caption text-fg-muted">
          {note}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The sentence of the row, which opens its details: native <details>, so it works from the keyboard
 * and without JavaScript. The summary reaches into the cell's padding to keep a 44 px target while
 * its text stays level with the other cells.
 */
function WhatCell({ event }: { event: AccessEventDTO }) {
  return (
    <details className="group/event">
      <summary className="-my-3 flex min-h-11 cursor-pointer list-none items-start gap-2 py-3 transition-colors duration-base hover:text-accent [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{event.summary}</span>
        <ChevronDown
          {...ICON_PROPS}
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-fg-muted transition-transform duration-base group-open/event:rotate-180"
        />
      </summary>
      <div className="pt-6 pb-1">
        <AuditEventDetails event={event} />
      </div>
    </details>
  );
}

function auditColumns({ now, links }: AuditCellContext): ReadonlyArray<DataTableColumn<AccessEventDTO>> {
  return [
    { key: "when", header: "When", sortKey: "when", className: TOP, cell: (event) => <WhenCell event={event} now={now} /> },
    {
      key: "who",
      header: "Who",
      className: TOP,
      cell: (event) => <PersonCell name={event.actor.name} note={actorNote(event.actor)} />,
    },
    {
      key: "what",
      header: "What",
      isRowHeader: true,
      className: `${TOP} min-w-80 whitespace-normal`,
      cell: (event) => <WhatCell event={event} />,
    },
    {
      key: "target",
      header: "Target",
      hideBelow: "md",
      className: TOP,
      cell: (event) => (
        <PersonCell
          name={event.target.name ?? "Not recorded"}
          note={targetNote(event.target)}
          href={targetHref(event.target, links)}
        />
      ),
    },
    {
      key: "outcome",
      header: "Outcome",
      className: TOP,
      cell: (event) => (
        <StatusBadge tone={AUDIT_OUTCOME_TONES[event.outcome]}>{AUDIT_OUTCOME_LABELS[event.outcome]}</StatusBadge>
      ),
    },
  ];
}

/** Why the log is empty, and the way back to every event when a search, a filter or the dates emptied it. */
function AuditListEmpty({ query, dateError }: { query: AuditListQuery; dateError: string | null }) {
  const showAll = (
    <TextLink href={AUDIT_LIST.resetHref(query)} variant="standalone">
      Show every event
    </TextLink>
  );
  if (dateError) {
    const { from, to } = query.filters;
    return (
      <EmptyState
        label="Check the dates"
        title="The dates are the wrong way round"
        description="“From” comes after “To”, so no day lies between them. Swap them, or clear one of them."
        action={
          <>
            <TextLink href={AUDIT_LIST.href(query, { filters: { from: to, to: from } })} variant="standalone">
              Swap the dates
            </TextLink>
            {showAll}
          </>
        }
      />
    );
  }
  if (!AUDIT_LIST.isFiltered(query)) {
    return (
      <EmptyState
        title="Nothing recorded yet"
        description="Changes to accounts, roles and passwords, exports and refused access changes show here as they happen."
      />
    );
  }
  const hasFilters = AUDIT_LIST.filterNames.some((name) => query.filters[name] !== undefined);
  const title = query.q
    ? `No events match “${query.q}”${hasFilters ? " with these filters" : ""}`
    : "No events match these filters";
  const description = query.q
    ? "The search looks at the names and email addresses of who acted and who it was about, as they were at the time. Check the spelling, try part of it, or remove a filter."
    : "Remove a filter above, or widen the dates, to see more of the log.";
  return <EmptyState label="No match" title={title} description={description} action={showAll} />;
}

/**
 * The audit log under the page header: the filter bar, the events and their pages. Reads the session,
 * the URL and one page of events, so render it under <Suspense>. Nothing here changes an event: there
 * is no control but the filters, the pages and each row's details.
 */
export async function AuditList({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePermission("audit.view");
  const query = AUDIT_LIST.parse(await searchParams);
  const dateError = auditDateRangeError(query.filters);
  const result = await listAccessEvents(query);
  const columns = auditColumns({ now: new Date(), links: result.links });
  return (
    <>
      <AuditFilterBar query={query} total={result.total} dateError={dateError} />
      <DataTable
        caption="Audit log"
        columns={columns}
        rows={result.items}
        rowKey={(event) => event.id}
        sort={AUDIT_LIST.tableSort(query)}
        empty={<AuditListEmpty query={query} dateError={dateError} />}
      />
      <ListFooter list={AUDIT_LIST} query={query} result={result} noun={AUDIT_EVENT_NOUN} />
    </>
  );
}

/** The columns' heads print while the events load; their cells never run. */
const SKELETON_COLUMNS = auditColumns({ now: new Date(0), links: { accounts: false, roles: false } });

/** The filter bar's selects and date fields beside the search box. */
const FILTER_FIELDS = 5;

/** The log's shape while it streams in: the bar's fields, then the table's heads over breathing rows. */
export function AuditListSkeleton() {
  return <AdminListSkeleton columns={SKELETON_COLUMNS} label="Loading the audit log" selects={FILTER_FIELDS} />;
}
