"use client";

import { useRef, useState, useTransition } from "react";

import { deleteAddressAction } from "@/actions/account";
import { FormNotice } from "@/components/account/form-notice";
import { formatAddressLine } from "@/components/checkout/form-values";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { AddressDTO } from "@/types/account";

import { addressName } from "./address-card";

const OFFLINE_MESSAGE = "The address could not be removed. Check your connection and try again.";
const REMOVED_FALLBACK_MESSAGE = "Address removed.";

export interface AddressRemoveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The address asked about; kept while the dialog closes so its text does not change. */
  address: AddressDTO;
  onRemoved: (message: string) => void;
}

/** What happens to a default the address holds when it goes. */
function successorNote(address: AddressDTO): string {
  if (address.isDefaultShipping || address.isDefaultBilling) {
    return " The address you changed most recently becomes the default in its place.";
  }
  return "";
}

/** Asks before an address leaves the book; orders already placed keep their own copy. */
export function AddressRemoveDialog({ open, onOpenChange, address, onRemoved }: AddressRemoveDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const keepRef = useRef<HTMLButtonElement>(null);

  const close = () => {
    if (isPending) return;
    setError(null);
    onOpenChange(false);
  };

  const remove = () => {
    if (isPending) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteAddressAction({ addressId: address.id });
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        onRemoved(result.message ?? REMOVED_FALLBACK_MESSAGE);
      } catch {
        setError(OFFLINE_MESSAGE);
      }
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else close();
      }}
      title={`Remove ${addressName(address)}?`}
      description={`${formatAddressLine(address)} leaves your address book. Orders already placed keep their own copy.${successorNote(address)}`}
      size="sm"
      initialFocusRef={keepRef}
      footer={
        <>
          <Button ref={keepRef} variant="secondary" disabled={isPending} onClick={close}>
            Keep it
          </Button>
          <Button isLoading={isPending} onClick={remove}>
            Remove address
          </Button>
        </>
      }
    >
      {error ? <FormNotice tone="error">{error}</FormNotice> : null}
    </Dialog>
  );
}
