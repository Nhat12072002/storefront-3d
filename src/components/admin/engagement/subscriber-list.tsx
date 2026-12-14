import { Download } from "lucide-react";

import {
  AdminListSkeleton,
  DataTable,
  EmptyState,
  FilterBar,
  formatCount,
  ListFooter,
  StatGrid,
  StatTile,
  StatusBadge,
  type CountNoun,
  type DataTableColumn,
  type FilterSelect,
  type RawSearchParams,
  type StatDelta,
} from "@/components/admin/kit";
import { buttonStyles } from "@/components/ui/button-styles";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { can } from "@/domain/access/can";
import { getCurrentStaff, requirePermission } from "@/lib/auth";
import {
  SUBSCRIBER_LIST,
  subscriberExportHref,
  type SubscriberListQuery,
} from "@/lib/validation/admin/engagement";
import {
  getNewsletterFigures,
  listNewsletterSubscribers,
  NEWSLETTER_RECENT_DAYS,
  type AdminSubscriberRow,
} from "@/server/admin";

import { SUBSCRIBERS_EMPTY_ID } from "./focus-after-change";
import { formatAdminDate } from "./format";
import { SOURCE_OPTIONS, sourceLabel, SUBSCRIBER_STATUS_LABELS, SUBSCRIBER_STATUS_OPTIONS } from "./labels";
import { RemoveSubscriber } from "./subscriber-actions";

const SUBSCRIBER_NOUN: CountNoun = { one: "subscriber", other: "subscribers" };

const SELECTS: readonly FilterSelect<"status" | "source">[] = [
  { name: "status", label: "Status", allLabel: "All statuses", options: SUBSCRIBER_STATUS_OPTIONS },
  { name: "source", label: "Source", allLabel: "All sources", options: SOURCE_OPTIONS },
];

function DateCell({ iso }: { iso: string | null }) {
  if (!iso) {
    return (
      <span className="text-fg-muted">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Not unsubscribed</span>
      </span>
    );
  }
  return <time dateTime={iso}>{formatAdminDate(iso)}</time>;
}

const COLUMNS: readonly DataTableColumn<AdminSubscriberRow>[] = [
  { key: "email", header: "Email", cell: (subscriber) => <span className="font-medium">{subscriber.email}</span>, className: "min-w-64" },
  { key: "source", header: "Source", cell: (subscriber) => sourceLabel(subscriber.source) },
  {
    key: "status",
    header: "Status",
    cell: (subscriber) =>
      subscriber.unsubscribedAt ? (
        <StatusBadge>{SUBSCRIBER_STATUS_LABELS.unsubscribed}</StatusBadge>
      ) : (
        <StatusBadge tone="positive">{SUBSCRIBER_STATUS_LABELS.subscribed}</StatusBadge>
      ),
  },
  {
    key: "subscribed",
    header: "Subscribed",
    sortKey: "subscribed",
    cell: (subscriber) => <DateCell iso={subscriber.createdAt} />,
  },
  { key: "unsubscribed", header: "Unsubscribed", cell: (subscriber) => <DateCell iso={subscriber.unsubscribedAt} /> },
];

/** Removing an address: a column only for a role that may (`newsletter.manage`). */
const REMOVE_COLUMN: DataTableColumn<AdminSubscriberRow> = {
  key: "actions",
  header: "Actions",
  isInteractive: true,
  cell: (subscriber) => <RemoveSubscriber subscriberId={subscriber.id} email={subscriber.email} />,
};

/** Focusable from script: the place the focus goes when the last row on the page is removed. */
function SubscribersEmpty({ query }: { query: SubscriberListQuery }) {
  return (
    <div id={SUBSCRIBERS_EMPTY_ID} tabIndex={-1} className="focus-visible:outline-offset-4">
      <SubscribersEmptyState query={query} />
    </div>
  );
}

function SubscribersEmptyState({ query }: { query: SubscriberListQuery }) {
  if (SUBSCRIBER_LIST.isFiltered(query)) {
    return (
      <EmptyState
        title="No subscribers match these filters"
        description="Try another search, or clear the filters to see the whole list."
        action={
          <TextLink href={SUBSCRIBER_LIST.resetHref(query)} variant="standalone">
            Clear all filters
          </TextLink>
        }
      />
    );
  }
  return (
    <EmptyState
      title="Nobody has signed up yet"
      description="Addresses from the newsletter forms in the footer, on the home page and at checkout land here."
    />
  );
}

/**
 * The subscriber list: search by email, status and source filters bound to the URL, newest sign-ups
 * first. Reads the session and the list, so it renders under the page's <Suspense>. It needs
 * `newsletter.view`; removing an address comes with `newsletter.manage` only.
 */
export async function SubscriberList({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const staff = await requirePermission("newsletter.view");
  const canRemove = can(staff.access, "newsletter.manage");
  const query = SUBSCRIBER_LIST.parse(await searchParams);
  const result = await listNewsletterSubscribers(query);
  return (
    <>
      <FilterBar
        list={SUBSCRIBER_LIST}
        query={query}
        label="Filter subscribers"
        search={{ label: "Search subscribers", placeholder: "Email address" }}
        selects={SELECTS}
        total={result.total}
        noun={SUBSCRIBER_NOUN}
      />
      <DataTable
        caption="Newsletter subscribers"
        columns={canRemove ? [...COLUMNS, REMOVE_COLUMN] : COLUMNS}
        rows={result.items}
        rowKey={(subscriber) => subscriber.id}
        sort={SUBSCRIBER_LIST.tableSort(query)}
        empty={<SubscribersEmpty query={query} />}
      />
      <ListFooter list={SUBSCRIBER_LIST} query={query} result={result} noun={SUBSCRIBER_NOUN} />
    </>
  );
}

/** The columns every reader of the list sees: the static shell holds nothing only some roles get. */
export function SubscriberListSkeleton() {
  return <AdminListSkeleton columns={COLUMNS} label="Loading subscribers" selects={SELECTS.length} />;
}

const COMPARED_WITH = `vs previous ${NEWSLETTER_RECENT_DAYS} days`;

/** Sign-ups against the 30 days before: more is good news, fewer is not. */
function signupDelta(recent: number, before: number): StatDelta {
  const change = recent - before;
  if (change === 0) return { value: "0", direction: "flat", tone: "neutral", label: COMPARED_WITH };
  return change > 0
    ? { value: `+${change}`, direction: "up", tone: "positive", label: COMPARED_WITH }
    : { value: `−${Math.abs(change)}`, direction: "down", tone: "negative", label: COMPARED_WITH };
}

/** The figures over the list: who gets the newsletter, who joined lately, who left. */
export async function NewsletterFigures() {
  await requirePermission("newsletter.view");
  const figures = await getNewsletterFigures();
  const everyone = SUBSCRIBER_LIST.parse({});
  return (
    <StatGrid label="Newsletter figures" columns={3} className="mb-10 lg:mb-12">
      <StatTile
        label="Subscribed"
        value={formatCount(figures.subscribed)}
        note="Addresses that get the newsletter."
        href={SUBSCRIBER_LIST.href(everyone, { filters: { status: "subscribed" } })}
      />
      <StatTile
        label={`Joined in ${NEWSLETTER_RECENT_DAYS} days`}
        value={formatCount(figures.joinedRecently)}
        delta={signupDelta(figures.joinedRecently, figures.joinedBefore)}
        note={`Sign-ups since ${formatAdminDate(figures.recentSince)}.`}
      />
      <StatTile
        label="Unsubscribed"
        value={formatCount(figures.unsubscribed)}
        note="Left the list. They stay on file until removed."
        href={SUBSCRIBER_LIST.href(everyone, { filters: { status: "unsubscribed" } })}
      />
    </StatGrid>
  );
}

/**
 * The page's action: the list as searched and filtered, as a CSV file, for a role that may export it
 * (`newsletter.export`), else nothing. Render it under <Suspense fallback={null}>, so the static shell
 * never holds a control only some roles get. A plain link, not next/link: the route handler answers
 * with a download, not a page, and records the export before it sends the file.
 */
export async function SubscriberExportLink({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const staff = await getCurrentStaff();
  if (!can(staff?.access ?? null, "newsletter.export")) return null;
  const query = SUBSCRIBER_LIST.parse(await searchParams);
  return (
    <a href={subscriberExportHref(query)} download className={buttonStyles({ variant: "secondary", size: "sm" })}>
      <Download {...ICON_PROPS} className="size-4" />
      {SUBSCRIBER_LIST.isFiltered(query) ? "Export filtered CSV" : "Export CSV"}
    </a>
  );
}
