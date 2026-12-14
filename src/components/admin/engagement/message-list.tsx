import {
  AdminListSkeleton,
  DataTable,
  EmptyState,
  FilterBar,
  formatCount,
  ListFooter,
  StatusBadge,
  type CountNoun,
  type DataTableColumn,
  type FilterSelect,
  type RawSearchParams,
} from "@/components/admin/kit";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { ContactStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { MESSAGE_LIST, type MessageListQuery } from "@/lib/validation/admin/engagement";
import { countNewMessages, listAdminMessages, type AdminMessageRow } from "@/server/admin";

import { excerpt, formatAdminDate } from "./format";
import {
  CONTACT_STATUS_LABELS,
  CONTACT_STATUS_OPTIONS,
  CONTACT_STATUS_TONES,
  CONTACT_TOPIC_OPTIONS,
  topicLabel,
} from "./labels";

const MESSAGE_NOUN: CountNoun = { one: "message", other: "messages" };

/** More characters than the one line the preview shows: the CSS truncation draws the ellipsis. */
const PREVIEW_LENGTH = 160;

const SELECTS: readonly FilterSelect<"status" | "topic">[] = [
  { name: "status", label: "Status", allLabel: "New and read", options: CONTACT_STATUS_OPTIONS },
  { name: "topic", label: "Topic", allLabel: "All topics", options: CONTACT_TOPIC_OPTIONS },
];

/**
 * The sender, which carries the row's link. An unread message reads as unread three ways: a
 * blueprint rule down the row's edge (the navigation's mark for "here"), the name in a heavier
 * weight, and "Unread" spoken first.
 */
function SenderCell({ message }: { message: AdminMessageRow }) {
  const isUnread = message.status === ContactStatus.NEW;
  return (
    <>
      {isUnread ? <span aria-hidden="true" className="absolute inset-y-2 left-0 w-0.5 bg-accent-line" /> : null}
      <span className="flex w-48 flex-col xl:w-56">
        <span className={cn("truncate", isUnread ? "font-semibold" : "font-normal")}>
          {isUnread ? <span className="sr-only">Unread: </span> : null}
          {message.name}
        </span>
        <span className="truncate text-caption font-normal text-fg-muted">{message.email}</span>
      </span>
    </>
  );
}

/** The topic over a one-line preview; the preview stays in the full colour while the message is unread. */
function MessageCell({ message }: { message: AdminMessageRow }) {
  return (
    <span className="flex w-56 flex-col lg:w-64 xl:w-80">
      <span className="type-label text-fg-muted">{topicLabel(message.topic)}</span>
      <span className={cn("truncate", message.status === ContactStatus.NEW ? "text-fg" : "text-fg-muted")}>
        {excerpt(message.message, PREVIEW_LENGTH)}
      </span>
    </span>
  );
}

const COLUMNS: readonly DataTableColumn<AdminMessageRow>[] = [
  { key: "from", header: "From", cell: (message) => <SenderCell message={message} /> },
  { key: "message", header: "Message", cell: (message) => <MessageCell message={message} /> },
  {
    key: "order",
    header: "Order",
    cell: (message) =>
      message.orderNumber ? (
        <span className="type-figure">{message.orderNumber}</span>
      ) : (
        <span className="text-fg-muted">
          <span aria-hidden="true">—</span>
          <span className="sr-only">None</span>
        </span>
      ),
  },
  {
    key: "received",
    header: "Received",
    sortKey: "received",
    cell: (message) => <time dateTime={message.createdAt}>{formatAdminDate(message.createdAt)}</time>,
  },
  {
    key: "status",
    header: "Status",
    cell: (message) => (
      <StatusBadge tone={CONTACT_STATUS_TONES[message.status]}>{CONTACT_STATUS_LABELS[message.status]}</StatusBadge>
    ),
  },
];

function MessagesEmpty({ query }: { query: MessageListQuery }) {
  if (MESSAGE_LIST.isFiltered(query)) {
    return (
      <EmptyState
        title="No messages match these filters"
        description="Try another search or status. Archived messages show only under Archived."
        action={
          <TextLink href={MESSAGE_LIST.resetHref(query)} variant="standalone">
            Clear all filters
          </TextLink>
        }
      />
    );
  }
  return (
    <EmptyState
      label="Inbox clear"
      title="Nothing in the inbox"
      description="Messages from the contact form land here. Archived ones show under the Archived status."
    />
  );
}

/**
 * The inbox: search, status and topic filters bound to the URL, newest first. Without a status filter
 * it holds new and read messages; the archive is one filter away. Reads the session and the messages,
 * so it renders under the page's <Suspense>; it needs `messages.view`.
 */
export async function MessageList({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePermission("messages.view");
  const query = MESSAGE_LIST.parse(await searchParams);
  const result = await listAdminMessages(query);
  return (
    <>
      <FilterBar
        list={MESSAGE_LIST}
        query={query}
        label="Filter messages"
        search={{ label: "Search messages", placeholder: "Name, email, order number or text" }}
        selects={SELECTS}
        total={result.total}
        noun={MESSAGE_NOUN}
      />
      <DataTable
        caption="Messages"
        columns={COLUMNS}
        rows={result.items}
        rowKey={(message) => message.id}
        rowHref={(message) => routes.adminMessage(message.id)}
        sort={MESSAGE_LIST.tableSort(query)}
        empty={<MessagesEmpty query={query} />}
      />
      <ListFooter list={MESSAGE_LIST} query={query} result={result} noun={MESSAGE_NOUN} />
    </>
  );
}

export function MessageListSkeleton() {
  return <AdminListSkeleton columns={COLUMNS} label="Loading messages" selects={SELECTS.length} />;
}

/** Beside the title: how many messages nobody has opened. */
export async function NewMessagesMeta() {
  await requirePermission("messages.view");
  const unread = await countNewMessages();
  if (unread === 0) return <StatusBadge>All read</StatusBadge>;
  return <StatusBadge tone="accent">{`${formatCount(unread)} new`}</StatusBadge>;
}
