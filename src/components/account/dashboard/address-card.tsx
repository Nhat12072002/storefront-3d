"use client";

import { MapPinCheck, PenLine, Trash2 } from "lucide-react";
import { useId, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { ICON_PROPS } from "@/components/ui/icon";
import { Spinner } from "@/components/ui/spinner";
import { padFigure } from "@/lib/utils";
import type { AddressDTO } from "@/types/account";

import { AddressLines } from "./address-lines";

/** Which defaults the address holds, as one line under it. */
function defaultsNote(address: AddressDTO): string | null {
  if (address.isDefaultShipping && address.isDefaultBilling) return "Used first for shipping and billing";
  if (address.isDefaultShipping) return "Used first for shipping";
  if (address.isDefaultBilling) return "Used first for billing";
  return null;
}

/** "Home", or the name on the address when it has no label. */
export function addressName(address: AddressDTO): string {
  return address.label ?? `${address.firstName} ${address.lastName}`;
}

interface CardActionProps {
  icon: ReactNode;
  onClick: () => void;
  /** Id of the card's heading: screen readers hear which address the action is for. */
  describedBy: string;
  isLoading?: boolean;
  isDisabled?: boolean;
  children: ReactNode;
}

function CardAction({ icon, onClick, describedBy, isLoading = false, isDisabled = false, children }: CardActionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isDisabled}
      aria-describedby={describedBy}
      aria-busy={isLoading || undefined}
      className="inline-flex min-h-11 items-center gap-2 text-small font-medium text-fg underline decoration-transparent underline-offset-[0.3em] transition-[text-decoration-color,opacity] duration-base hover:decoration-current disabled:cursor-not-allowed disabled:opacity-45"
    >
      {isLoading ? <Spinner /> : icon}
      {children}
    </button>
  );
}

export interface AddressCardProps {
  address: AddressDTO;
  /** Position in the book, from 0: printed "01". */
  index: number;
  /** A change to the book is under way: the actions wait for it. */
  isBusy: boolean;
  isSettingDefault: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onSetDefault: () => void;
}

/**
 * One address of the book on a surface plate: its number and label, the postal lines, which default
 * it holds, then edit, make default and remove. The default shipping address carries the blueprint
 * "Default" badge, the one accent of the page.
 */
export function AddressCard(props: AddressCardProps) {
  const { address, index, isBusy, isSettingDefault, onEdit, onRemove, onSetDefault } = props;
  const headingId = useId();
  const note = defaultsNote(address);

  return (
    <li className="flex flex-col rounded-xs ground-surface p-6 md:p-8">
      <div className="flex min-h-6 items-start justify-between gap-4">
        <h2 id={headingId} className="min-w-0 truncate type-label text-fg-muted">
          <span className="type-figure text-fg">{padFigure(index + 1)}</span>
          <span aria-hidden="true"> — </span>
          <span>{addressName(address)}</span>
        </h2>
        {address.isDefaultShipping ? (
          <Badge tone="accent">Default</Badge>
        ) : address.isDefaultBilling ? (
          <Badge>Billing</Badge>
        ) : null}
      </div>
      <div className="mt-6 flex flex-1 flex-col">
        <AddressLines address={address} hasPhone />
        {note ? <p className="mt-5 type-label text-fg-muted">{note}</p> : null}
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 border-t border-line pt-2">
        <CardAction icon={<PenLine {...ICON_PROPS} className="size-4" />} onClick={onEdit} describedBy={headingId} isDisabled={isBusy}>
          Edit
        </CardAction>
        {address.isDefaultShipping ? null : (
          <CardAction
            icon={<MapPinCheck {...ICON_PROPS} className="size-4" />}
            onClick={onSetDefault}
            describedBy={headingId}
            isLoading={isSettingDefault}
            isDisabled={isBusy}
          >
            Make default
          </CardAction>
        )}
        <CardAction icon={<Trash2 {...ICON_PROPS} className="size-4" />} onClick={onRemove} describedBy={headingId} isDisabled={isBusy}>
          Remove
        </CardAction>
      </div>
    </li>
  );
}
