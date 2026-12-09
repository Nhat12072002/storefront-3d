import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { formatOrderDate } from "@/components/orders";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { SpecList } from "@/components/ui/spec-list";
import { TextLink } from "@/components/ui/text-link";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { listingSearchParams, routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { OrderStatus } from "@/generated/prisma/enums";
import type { AccountProfileDTO, AddressDTO } from "@/types/account";
import type { OrderHistoryDTO } from "@/types/order";

import { AccountHeading } from "./account-heading";
import { AddressLines } from "./address-lines";
import { OrderList, OrderListSkeleton } from "./order-list";
import { OverviewFigures, OverviewFiguresSkeleton, type OverviewFigure } from "./overview-figures";
import { SheetSectionHead } from "./sheet-section";

const RECENT_ORDER_COUNT = 3;

/** Orders that have not reached the end of their road yet. */
const OPEN_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.PENDING,
  OrderStatus.PAID,
  OrderStatus.PROCESSING,
  OrderStatus.SHIPPED,
]);

const NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"] as const;

/** "December 2026", pinned to UTC like every order date. */
const MEMBER_SINCE_FORMAT = new Intl.DateTimeFormat(STORE.locale, { month: "long", year: "numeric", timeZone: "UTC" });

const SECTION_IDS = {
  orders: "overview-orders",
  address: "overview-address",
  profile: "overview-profile",
  shortcuts: "overview-shortcuts",
} as const;

/** Small counts in words, as running text writes them: "Two orders". */
function countWord(count: number): string {
  return NUMBER_WORDS[count] ?? String(count);
}

function overviewLead(history: OrderHistoryDTO): string {
  const opening = "Your orders, addresses and saved pieces, kept on one sheet.";
  if (history.total === 0) return `${opening} Nothing has been ordered yet.`;
  const openCount = history.items.filter((order) => OPEN_STATUSES.has(order.status)).length;
  if (openCount === 0) return `${opening} No order is in progress right now.`;
  return `${opening} ${countWord(openCount)} ${openCount === 1 ? "order is" : "orders are"} in progress.`;
}

interface FigureSource {
  history: OrderHistoryDTO;
  defaultAddress: AddressDTO | undefined;
  addressCount: number;
  savedCount: number;
}

function overviewFigures({ history, defaultAddress, addressCount, savedCount }: FigureSource): OverviewFigure[] {
  const latest = history.items[0];
  return [
    {
      term: "Orders",
      value: history.total,
      note: latest ? `Last placed ${formatOrderDate(latest.placedAt)}` : "None placed yet",
    },
    {
      term: "Addresses",
      value: addressCount,
      note: defaultAddress ? `Default in ${defaultAddress.city}` : "None saved yet",
    },
    {
      term: "Saved pieces",
      value: savedCount,
      note: savedCount > 0 ? "Waiting on your wishlist" : "Nothing saved yet",
    },
  ];
}

/** The link at the end of a section rule; `hiddenLabel` completes its name for screen readers ("Manage addresses"). */
function AsideLink({ href, label, hiddenLabel }: { href: string; label: string; hiddenLabel?: string }) {
  return (
    <TextLink href={href} variant="standalone" className="text-small">
      {label}
      {hiddenLabel ? <VisuallyHidden> {hiddenLabel}</VisuallyHidden> : null}
    </TextLink>
  );
}

function RecentOrders({ history }: { history: OrderHistoryDTO }) {
  const recent = history.items.slice(0, RECENT_ORDER_COUNT);
  return (
    <section aria-labelledby={SECTION_IDS.orders}>
      <SheetSectionHead
        index={1}
        id={SECTION_IDS.orders}
        title="Recent orders"
        aside={history.total > 0 ? <AsideLink href={routes.accountOrders()} label="All orders" /> : null}
      />
      {recent.length > 0 ? (
        // Its top hairline sits on the rule of the head, so the two read as one line.
        <OrderList orders={recent} labelledBy={SECTION_IDS.orders} className="-mt-px" />
      ) : (
        <div className="flex flex-col items-start gap-6 py-10 md:py-14">
          <p className="max-w-[44ch] text-body text-fg-muted">
            Nothing ordered yet. Orders you place while signed in appear here, with every step from the bench
            to your door.
          </p>
          <ButtonLink href={`${routes.shop()}${listingSearchParams({ sort: "best-selling" })}`}>
            Shop best sellers
          </ButtonLink>
        </div>
      )}
    </section>
  );
}

function DefaultAddress({ address }: { address: AddressDTO | undefined }) {
  return (
    <section aria-labelledby={SECTION_IDS.address} className="flex flex-col">
      <SheetSectionHead
        index={2}
        id={SECTION_IDS.address}
        title="Default address"
        aside={<AsideLink href={routes.accountAddresses()} label="Manage" hiddenLabel="addresses" />}
      />
      {address ? (
        <div className="flex flex-col gap-4 pt-6">
          {address.label ? <p className="type-label text-fg-muted">{address.label}</p> : null}
          <AddressLines address={address} hasPhone />
          <p className="mt-2 text-small text-fg-muted">Checkout starts from this address; you can change it there.</p>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-2 pt-6">
          <p className="max-w-[40ch] text-body text-fg-muted">
            No address saved yet. Save one and checkout fills it in for you.
          </p>
          <TextLink href={routes.accountAddresses()} variant="standalone">
            Add an address
          </TextLink>
        </div>
      )}
    </section>
  );
}

/** An email that wraps after its "@" when the column is too narrow, rather than mid-word. */
function WrappingEmail({ email }: { email: string }) {
  const at = email.lastIndexOf("@");
  if (at < 0) return <span className="wrap-anywhere">{email}</span>;
  return (
    <span className="wrap-anywhere">
      {email.slice(0, at + 1)}
      <wbr />
      {email.slice(at + 1)}
    </span>
  );
}

function ProfileSummary({ profile }: { profile: AccountProfileDTO }) {
  return (
    <section aria-labelledby={SECTION_IDS.profile} className="flex flex-col">
      <SheetSectionHead
        index={3}
        id={SECTION_IDS.profile}
        title="Profile"
        aside={<AsideLink href={routes.accountSettings()} label="Edit" hiddenLabel="your details" />}
      />
      <SpecList
        className="-mt-px"
        items={[
          { term: "Name", value: `${profile.firstName} ${profile.lastName}` },
          { term: "Email", value: <WrappingEmail email={profile.email} /> },
          { term: "Phone", value: profile.phone ?? <span className="text-fg-muted">Not given</span> },
          {
            term: "Member since",
            value: <time dateTime={profile.createdAt}>{MEMBER_SINCE_FORMAT.format(new Date(profile.createdAt))}</time>,
          },
          { term: "Monthly letter", value: profile.marketingOptIn ? "Subscribed" : "Not subscribed" },
        ]}
      />
    </section>
  );
}

interface Shortcut {
  href: string;
  title: string;
  description: ReactNode;
}

function Shortcuts({ savedCount }: { savedCount: number }) {
  const shortcuts: Shortcut[] = [
    {
      href: routes.trackOrder(),
      title: "Track an order",
      description: "Follow any order with its number and email, including one placed as a guest.",
    },
    {
      href: routes.wishlist(),
      title: "Wishlist",
      description:
        savedCount > 0
          ? `${countWord(savedCount)} ${savedCount === 1 ? "piece waits" : "pieces wait"} there for a closer look.`
          : "Save pieces while you browse and they wait there for you.",
    },
  ];
  return (
    <section aria-labelledby={SECTION_IDS.shortcuts}>
      <SheetSectionHead index={4} id={SECTION_IDS.shortcuts} title="Shortcuts" />
      <ul className="grid md:grid-cols-2 md:gap-x-gutter">
        {shortcuts.map((shortcut) => (
          <li key={shortcut.href}>
            <Link
              href={shortcut.href}
              className="group/shortcut flex min-h-11 items-start justify-between gap-6 border-b border-line py-6 md:py-8"
            >
              <span className="flex flex-col gap-2">
                <span className="text-title-sm text-fg">{shortcut.title}</span>
                <span className="max-w-[40ch] text-small text-fg-muted">{shortcut.description}</span>
              </span>
              <ArrowRight
                {...ICON_PROPS}
                className="mt-1.5 size-5 shrink-0 text-fg-muted transition-[translate,color] duration-base ease-out group-hover/shortcut:translate-x-1 group-hover/shortcut:text-fg"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface AccountOverviewProps {
  history: OrderHistoryDTO;
  /** The address book, default shipping address first. */
  addresses: readonly AddressDTO[];
  profile: AccountProfileDTO;
  /** Pieces on the wishlist. */
  savedCount: number;
}

/**
 * The first page of the account: a greeting, the counts of the account in figures, the latest orders,
 * the default address, the profile and the way to the order tracker and the wishlist.
 */
export function AccountOverview({ history, addresses, profile, savedCount }: AccountOverviewProps) {
  const defaultAddress = addresses.find((address) => address.isDefaultShipping) ?? addresses[0];
  return (
    <>
      <AccountHeading title={`Hello, ${profile.firstName}.`} className="wrap-anywhere" />
      <p className="mt-6 max-w-[44ch] text-lead text-fg-muted md:mt-8">{overviewLead(history)}</p>
      <OverviewFigures
        figures={overviewFigures({ history, defaultAddress, addressCount: addresses.length, savedCount })}
        className="mt-12 md:mt-16"
      />
      <div className="mt-16 flex flex-col gap-16 md:mt-24 md:gap-24">
        <RecentOrders history={history} />
        <div className="grid gap-x-gutter gap-y-16 md:grid-cols-2">
          <DefaultAddress address={defaultAddress} />
          <ProfileSummary profile={profile} />
        </div>
        <Shortcuts savedCount={savedCount} />
      </div>
    </>
  );
}

/** The greeting in place, then figures and order rows in their shape while the overview streams in. */
export function AccountOverviewSkeleton() {
  return (
    <>
      <AccountHeading title="Hello." />
      <div role="status">
        <VisuallyHidden>Loading your account</VisuallyHidden>
        <Skeleton className="mt-6 h-6 w-full max-w-md md:mt-8" />
        <OverviewFiguresSkeleton className="mt-12 md:mt-16" />
        <div className="mt-16 md:mt-24">
          <div className="flex min-h-11 items-center border-b border-line">
            <Skeleton className="h-3 w-36" />
          </div>
          <OrderListSkeleton label={null} className="-mt-px" />
        </div>
      </div>
    </>
  );
}
