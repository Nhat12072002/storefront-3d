import { Mail } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  AdminPageHeader,
  AdminPageHeaderSkeleton,
  DefinitionList,
  Panel,
  StatusBadge,
  type DefinitionItem,
} from "@/components/admin/kit";
import { buttonStyles } from "@/components/ui/button-styles";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { can } from "@/domain/access/can";
import { ORDER_STATUS_LABELS } from "@/domain/orders";
import { ContactStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth";
import { getAdminMessage, type AdminMessageDetail } from "@/server/admin";

import { formatAdminDateTime } from "./format";
import { CONTACT_STATUS_LABELS, CONTACT_STATUS_TONES, topicLabel } from "./labels";
import { MarkReadOnView, MessageStatusActions } from "./message-actions";

/**
 * A link inside a fact: blueprint, underlined. The vertical padding of an inline box widens its hit
 * area to 44 px without moving the text around it.
 */
const INLINE_LINK_CLASSES =
  "py-3.5 text-accent underline decoration-current/35 decoration-1 underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current";

/** RFC 6068 wants CRLF line breaks in a mailto body. */
const MAILTO_LINE_BREAK = "\r\n";

/**
 * The message beside its sender from xl, where both columns are wide enough to read (an address on
 * one line); stacked below that, the message first.
 */
const DETAIL_GRID_CLASSES = "grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)] xl:gap-8";

/**
 * "Reply by email" opens the admin's mail program, addressed and titled, with a greeting to start
 * from. The "@" stays readable; everything else is encoded ("+" in an address included, which some
 * mail programs would otherwise read as a space).
 */
function mailtoAddress(email: string): string {
  return `mailto:${encodeURIComponent(email).replace("%40", "@")}`;
}

function replyHref(message: AdminMessageDetail): string {
  const subject = message.orderNumber
    ? `Your message about order ${message.orderNumber}`
    : `Your message to ${STORE.name}`;
  const firstName = message.name.split(" ")[0];
  const body = `Hi ${firstName},${MAILTO_LINE_BREAK}${MAILTO_LINE_BREAK}`;
  return `${mailtoAddress(message.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * The order the sender names: linked when the number matches an order the role may open
 * (`orders.view`), said plainly otherwise. The email match is a hint, never proof: the contact form is
 * public and does not verify the address, so the admin confirms with the order's own address before
 * changing the order.
 */
function OrderFact({ message, canOpenOrder }: { message: AdminMessageDetail; canOpenOrder: boolean }) {
  if (!message.orderNumber) return <span className="text-fg-muted">Not given</span>;
  if (!message.order) {
    return (
      <span className="flex flex-col gap-1">
        <span className="type-figure">{message.orderNumber}</span>
        <span className="text-caption text-fg-muted">No order has this number.</span>
      </span>
    );
  }
  const { order } = message;
  return (
    <span className="flex flex-col gap-1">
      <span>
        {canOpenOrder ? (
          <Link href={routes.adminOrder(order.id)} className={`${INLINE_LINK_CLASSES} type-figure`}>
            {order.number}
          </Link>
        ) : (
          <span className="type-figure">{order.number}</span>
        )}
        <span className="text-fg-muted"> · {ORDER_STATUS_LABELS[order.status]}</span>
      </span>
      <span className="text-caption text-fg-muted">
        {order.isSameEmail
          ? "Same email as this order. Not verified: anyone can type any address in the contact form."
          : "Placed with another email address."}
      </span>
    </span>
  );
}

/** Who wrote and what they wrote about; the topic, the date and the status stand in the header. */
function senderFacts(message: AdminMessageDetail, canOpenOrder: boolean): DefinitionItem[] {
  return [
    { term: "Name", value: message.name },
    {
      term: "Email",
      value: (
        <a href={mailtoAddress(message.email)} className={INLINE_LINK_CLASSES}>
          {message.email}
        </a>
      ),
    },
    { term: "Order", value: <OrderFact message={message} canOpenOrder={canOpenOrder} /> },
  ];
}

/**
 * One message: the header with its status and actions, the text as the sender wrote it (line breaks
 * kept), and the sender's facts beside it. Reads the session, the id and the message, so it renders
 * under the page's <Suspense>; an unknown id is the admin's not-found page. It needs `messages.view`.
 *
 * The status controls, and marking a new message read on view, come with `messages.manage` only: a
 * role that may only read (a Viewer) leaves a new message new, so it still stands out to whoever
 * answers it. Replying by email needs no permission of the shop's: it opens the reader's mail program.
 */
export async function MessageDetail({ params }: { params: Promise<{ messageId: string }> }) {
  const staff = await requirePermission("messages.view");
  const { messageId } = await params;
  const message = await getAdminMessage(messageId);
  if (!message) notFound();

  const canManage = can(staff.access, "messages.manage");
  const idPrefix = `message-${message.id}`;
  return (
    <>
      <AdminPageHeader
        section="messages"
        crumbs={[{ label: message.name }]}
        title={message.name}
        meta={<StatusBadge tone={CONTACT_STATUS_TONES[message.status]}>{CONTACT_STATUS_LABELS[message.status]}</StatusBadge>}
        lead={
          <>
            {topicLabel(message.topic)} · received{" "}
            <time dateTime={message.createdAt}>{formatAdminDateTime(message.createdAt)}</time>
          </>
        }
        actions={
          <>
            {canManage ? <MessageStatusActions messageId={message.id} status={message.status} /> : null}
            <a href={replyHref(message)} className={buttonStyles({ variant: "primary", size: "sm" })}>
              <Mail {...ICON_PROPS} className="size-4" />
              Reply by email
            </a>
          </>
        }
      />
      {canManage ? <MarkReadOnView messageId={message.id} isNew={message.status === ContactStatus.NEW} /> : null}
      <div className={DETAIL_GRID_CLASSES}>
        <Panel title="Message" id={`${idPrefix}-text`} index={1}>
          <p className="max-w-[68ch] text-body whitespace-pre-line wrap-break-word text-fg">{message.message}</p>
        </Panel>
        <Panel title="Sender" id={`${idPrefix}-sender`} index={2}>
          <DefinitionList items={senderFacts(message, can(staff.access, "orders.view"))} />
        </Panel>
      </div>
    </>
  );
}

/** The message page while it loads: the trail back to the inbox at once, then the two panels' frames. */
export function MessageDetailSkeleton() {
  return (
    <>
      <AdminPageHeaderSkeleton section="messages" hasLead />
      <div
        role="status"
        className={DETAIL_GRID_CLASSES}
      >
        <span className="sr-only">Loading the message</span>
        <div aria-hidden="true" className="flex flex-col gap-3 border border-line p-4 md:p-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/4" />
        </div>
        <div aria-hidden="true" className="flex flex-col gap-3 border border-line p-4 md:p-5">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="mt-3 h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    </>
  );
}
