import { Ban, Lock, Trash2 } from "lucide-react";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { createCouponAction, deleteCouponAction, disableCouponAction, updateCouponAction } from "@/actions/admin/coupons";
import {
  AdminPageHeader,
  AdminPageHeaderSkeleton,
  ConfirmDialog,
  formatCountNoun,
  StatGrid,
  StatGridSkeleton,
  StatTile,
  type CountNoun,
} from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders/format";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { can } from "@/domain/access/can";
import { missingAbility } from "@/domain/access/messages";
import { requirePermission } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { couponFormValues, NEW_COUPON_VALUES } from "@/lib/validation/admin/coupons";
import { getAdminCoupon, type AdminCouponDetail } from "@/server/admin";
import type { StaffAccess } from "@/types/access";

import { formatCouponTerms, formatCouponUses, formatCouponWindow } from "./coupon-format";
import { CouponForm, CouponFormView } from "./coupon-form";
import { CouponStateBadge } from "./coupon-state-badge";

const USE_NOUN: CountNoun = { one: "use", other: "uses" };
const ORDER_NOUN: CountNoun = { one: "order", other: "orders" };

/** What it has done so far: uses against the limit, the money it took off, and when it was last used. */
function CouponFigures({ coupon }: { coupon: AdminCouponDetail }) {
  const uses = formatCouponUses(coupon.usageCount, coupon.usageLimit);
  const { discountGiven, lastUsedAt } = coupon.usage;
  const usesLeft = coupon.usageLimit === null ? null : Math.max(0, coupon.usageLimit - coupon.usageCount);
  return (
    <StatGrid label={`Figures of ${coupon.code}`} columns={3}>
      <StatTile
        label="Uses"
        value={
          <>
            <span aria-hidden="true">{uses.shown}</span>
            <span className="sr-only">{uses.spoken}</span>
          </>
        }
        note={usesLeft === null ? "No limit on the total." : `${formatCountNoun(usesLeft, USE_NOUN)} left.`}
      />
      <StatTile label="Discount given" value={formatMoney(discountGiven)} note="Off the orders that were not cancelled." />
      <StatTile
        label="Last used"
        value={lastUsedAt ? <time dateTime={lastUsedAt}>{formatOrderDate(lastUsedAt)}</time> : "—"}
        note={lastUsedAt ? "The latest order placed with it." : "No order has used it yet."}
      />
    </StatGrid>
  );
}

/** Disable while it is on; delete only while no order points to it (the form's last section says why). */
function CouponActions({ coupon }: { coupon: AdminCouponDetail }) {
  const canDelete = coupon.usage.orderCount === 0;
  return (
    <>
      {coupon.isActive ? (
        <ConfirmDialog
          triggerLabel="Disable"
          triggerIcon={<Ban {...ICON_PROPS} className="size-4" />}
          title={`Disable ${coupon.code}?`}
          description="Shoppers can no longer apply it, and carts holding it drop it. Orders placed with it keep their discount. You can switch it back on below."
          confirmLabel="Disable coupon"
          action={disableCouponAction.bind(null, coupon.id)}
        />
      ) : null}
      {canDelete ? (
        <ConfirmDialog
          triggerLabel="Delete"
          triggerIcon={<Trash2 {...ICON_PROPS} className="size-4" />}
          title={`Delete ${coupon.code}?`}
          description="No order has used it, so only the code goes. Carts holding it drop it. This cannot be undone."
          confirmLabel="Delete coupon"
          action={deleteCouponAction.bind(null, coupon.id)}
          redirectTo={routes.adminCoupons()}
        />
      ) : null}
    </>
  );
}

function availabilityNote({ usage }: AdminCouponDetail): string {
  const switchedOff = "Switched off, shoppers can no longer apply it.";
  if (usage.orderCount === 0) return `${switchedOff} No order has used it, so it can also be deleted.`;
  return `${switchedOff} It is on ${formatCountNoun(usage.orderCount, ORDER_NOUN)}, so it stays for their records and cannot be deleted.`;
}

/** The top of a sheet the role may only look at: why nothing on it can be changed. */
function ViewOnlyNote({ children }: { children: ReactNode }) {
  return (
    <p role="note" className="flex items-start gap-3 border border-dashed border-line-strong px-4 py-3 text-small text-fg-muted">
      <Lock {...ICON_PROPS} className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** "View only. Your role, Viewer, can't change coupons." */
function viewOnlyMessage(access: StaffAccess): string {
  return `View only. Your role, ${access.roleName}, can't ${missingAbility(access, "coupons.manage")}.`;
}

/**
 * One coupon: its terms and state in the header with the disable and delete actions, what it has
 * done so far, then the form. Reads the session, the id and the coupon, so it renders under the
 * page's <Suspense>; an unknown id is the admin's not-found page. It needs `coupons.view`; without
 * `coupons.manage` the sheet is view only: a note says so, the form's controls are disabled, and
 * there is no save bar, no disable and no delete.
 */
export async function CouponSheet({ params }: { params: Promise<{ couponId: string }> }) {
  const staff = await requirePermission("coupons.view");
  const { couponId } = await params;
  const coupon = await getAdminCoupon(couponId);
  if (!coupon) notFound();

  const canManage = can(staff.access, "coupons.manage");
  const hasActions = canManage && (coupon.isActive || coupon.usage.orderCount === 0);
  const idPrefix = `coupon-${coupon.id}`;
  return (
    <>
      <AdminPageHeader
        section="coupons"
        crumbs={[{ label: coupon.code }]}
        title={coupon.code}
        meta={<CouponStateBadge state={coupon.state} />}
        lead={`${formatCouponTerms(coupon)} · ${formatCouponWindow(coupon)}`}
        actions={hasActions ? <CouponActions coupon={coupon} /> : null}
      />
      <div className="flex flex-col gap-10 lg:gap-12">
        {canManage ? null : <ViewOnlyNote>{viewOnlyMessage(staff.access)}</ViewOnlyNote>}
        <CouponFigures coupon={coupon} />
        {canManage ? (
          <CouponForm
            action={updateCouponAction.bind(null, coupon.id)}
            defaults={couponFormValues(coupon)}
            version={coupon.updatedAt}
            idPrefix={idPrefix}
            usageCount={coupon.usageCount}
            availabilityNote={availabilityNote(coupon)}
            saveLabel="Save coupon"
          />
        ) : (
          <CouponFormView
            defaults={couponFormValues(coupon)}
            idPrefix={idPrefix}
            usageCount={coupon.usageCount}
            availabilityNote={availabilityNote(coupon)}
          />
        )}
      </div>
    </>
  );
}

/** The form for a new code (`coupons.manage`). Reads the session only; the page's header is static. */
export async function NewCouponForm() {
  await requirePermission("coupons.manage");
  return (
    <CouponForm
      action={createCouponAction}
      defaults={NEW_COUPON_VALUES}
      version="new"
      idPrefix="coupon-new"
      usageCount={null}
      availabilityNote="Switched on, it works from its first day. Leave it off to prepare a code before you announce it."
      saveLabel="Create coupon"
    />
  );
}

/** Fields per section of the form: code, discount, conditions, limits, availability. */
const FORM_SKELETON_FIELDS = [2, 2, 3, 2, 1] as const;

/** The form's five sections in outline. */
function FormSectionsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-10 xl:gap-12">
      {FORM_SKELETON_FIELDS.map((fields, section) => (
        <div key={section} className="grid gap-x-gutter gap-y-6 border-t border-line pt-6 xl:grid-cols-12 xl:pt-8">
          <div className="flex flex-col gap-3 xl:col-span-4">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-3.5 w-56 max-w-full" />
          </div>
          <div className="flex flex-col gap-6 xl:col-span-8">
            {Array.from({ length: fields }, (_, field) => (
              <div key={field} className="flex flex-col gap-2">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-13 w-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The new coupon's form while the session is checked. */
export function CouponFormSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading the form</span>
      <FormSectionsSkeleton />
    </div>
  );
}

/** The coupon page while it loads: the trail back to the list at once, then the figures and the form in outline. */
export function CouponSheetSkeleton() {
  return (
    <>
      <AdminPageHeaderSkeleton section="coupons" hasLead />
      <div role="status" className="flex flex-col gap-10 lg:gap-12">
        <span className="sr-only">Loading the coupon</span>
        <StatGridSkeleton tiles={3} columns={3} />
        <FormSectionsSkeleton />
      </div>
    </>
  );
}
