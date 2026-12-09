"use client";

import { Plus } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import { setDefaultAddressAction } from "@/actions/account";
import type { AddressDefaults } from "@/components/checkout/form-values";
import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast-store";
import type { AddressDTO } from "@/types/account";

import { AccountHeading } from "./account-heading";
import { AddressCard } from "./address-card";
import { AddressDialog } from "./address-dialog";
import { AddressRemoveDialog } from "./address-remove-dialog";
import { useCloseDialogsOnHide } from "./use-close-dialogs-on-hide";

const OFFLINE_MESSAGE = "Check your connection and try again.";

export interface AddressBookProps {
  /** Default shipping address first, as getAddressBook orders them. */
  addresses: readonly AddressDTO[];
  /** MAX_SAVED_ADDRESSES of the account service. */
  maxAddresses: number;
  labelMaxLength: number;
  newAddressDefaults: AddressDefaults;
}

interface EditorState {
  /** Remounts the form for every opening, so each one starts clean. */
  key: number;
  isOpen: boolean;
  address: AddressDTO | null;
  /** Opened from the empty book, whose button is gone once the first address is saved. */
  isFromEmptyBook: boolean;
}

interface RemovalState {
  isOpen: boolean;
  address: AddressDTO;
}

/** Make an address the default shipping address, reporting the result in a toast. */
function useSetDefault(onChanged: () => void) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const setDefault = (address: AddressDTO) => {
    setPendingId(address.id);
    startTransition(async () => {
      try {
        const result = await setDefaultAddressAction({ addressId: address.id, kind: "shipping" });
        if (result.ok) {
          toast({ tone: "success", title: result.message ?? "Default address changed." });
          onChanged();
        } else {
          toast({ tone: "error", title: "Could not change the default", description: result.error.message });
        }
      } catch {
        toast({ tone: "error", title: "Could not change the default", description: OFFLINE_MESSAGE });
      }
    });
  };
  return { setDefault, pendingId: isPending ? pendingId : null };
}

/**
 * Moves focus to the page heading once a change has taken away the control that held it. As the
 * book's own effect it runs after the dialog's, which first hands focus back to that control. Each
 * request is handled once, so the page shown again from a hidden Activity leaves focus where it is.
 */
function useHeadingFocus() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const handledRef = useRef(0);
  const [requested, setRequested] = useState(0);

  useEffect(() => {
    if (requested === handledRef.current) return;
    handledRef.current = requested;
    headingRef.current?.focus();
  }, [requested]);

  return { headingRef, focusHeading: () => setRequested((count) => count + 1) };
}

/**
 * The address book: the count and the way to add one, a surface plate per address (the default
 * first), and the dialogs that add, change and remove them. Every change re-renders the page on the
 * server, so the plates always show what is saved.
 */
export function AddressBook({ addresses, maxAddresses, labelMaxLength, newAddressDefaults }: AddressBookProps) {
  const [editor, setEditor] = useState<EditorState>({ key: 0, isOpen: false, address: null, isFromEmptyBook: false });
  const [removal, setRemoval] = useState<RemovalState | null>(null);
  // Removing an address or making it the default takes its button away with it.
  const { headingRef, focusHeading } = useHeadingFocus();
  const { setDefault, pendingId } = useSetDefault(focusHeading);
  const hostRef = useRef<HTMLDivElement>(null);
  const fullNoteId = useId();
  useCloseDialogsOnHide(hostRef);

  const isFull = addresses.length >= maxAddresses;
  const openEditor = (address: AddressDTO | null) =>
    setEditor((current) => ({ key: current.key + 1, isOpen: true, address, isFromEmptyBook: addresses.length === 0 }));
  const closeEditor = () => setEditor((current) => ({ ...current, isOpen: false }));
  const closeRemoval = () => setRemoval((current) => (current ? { ...current, isOpen: false } : null));

  const addButton = (
    <Button
      iconStart={<Plus {...ICON_PROPS} className="size-4" />}
      disabled={isFull}
      aria-describedby={isFull ? fullNoteId : undefined}
      onClick={() => openEditor(null)}
    >
      Add an address
    </Button>
  );

  return (
    <div ref={hostRef}>
      {/* Phones read heading, lead, then the button; from md the button sits at the end of the heading. */}
      <div className="grid items-end gap-x-8 md:grid-cols-[minmax(0,1fr)_auto]">
        <AccountHeading
          ref={headingRef}
          title="Addresses"
          figure={{ value: addresses.length, label: "saved" }}
          className="md:col-start-1 md:row-start-1"
        />
        <p className="mt-6 max-w-[46ch] text-lead text-fg-muted md:col-span-2 md:row-start-2 md:mt-8">
          Checkout offers every address you keep here, starting with the default.
        </p>
        {addresses.length > 0 ? <div className="mt-8 md:col-start-2 md:row-start-1 md:mt-0">{addButton}</div> : null}
      </div>
      {isFull ? (
        <p id={fullNoteId} className="mt-6 max-w-[52ch] border-l-2 border-accent-line py-1 pl-4 text-small text-fg">
          Your address book is full: it keeps up to {maxAddresses} addresses. Remove one you no longer use to add
          another.
        </p>
      ) : null}
      {addresses.length === 0 ? (
        <div className="mt-10 flex flex-col items-start gap-6 border-t border-line py-16 md:mt-14 md:py-24">
          <p className="max-w-[18ch] text-headline">No addresses yet.</p>
          <p className="max-w-[44ch] text-lead text-fg-muted">
            Save the places you ship to, and checkout fills them in for you.
          </p>
          <div className="mt-2">{addButton}</div>
        </div>
      ) : (
        <ul className="mt-10 grid gap-gutter md:mt-14 md:grid-cols-2">
          {addresses.map((address, index) => (
            <AddressCard
              key={address.id}
              address={address}
              index={index}
              isBusy={pendingId !== null}
              isSettingDefault={pendingId === address.id}
              onEdit={() => openEditor(address)}
              onRemove={() => setRemoval({ isOpen: true, address })}
              onSetDefault={() => setDefault(address)}
            />
          ))}
        </ul>
      )}
      <AddressDialog
        key={editor.key}
        open={editor.isOpen}
        onOpenChange={(isOpen) => (isOpen ? null : closeEditor())}
        address={editor.address}
        newAddressDefaults={newAddressDefaults}
        isFirstAddress={addresses.length === 0}
        labelMaxLength={labelMaxLength}
        onSaved={(message) => {
          closeEditor();
          if (editor.isFromEmptyBook) focusHeading();
          toast({ tone: "success", title: message });
        }}
      />
      {removal ? (
        <AddressRemoveDialog
          open={removal.isOpen}
          onOpenChange={(isOpen) => (isOpen ? null : closeRemoval())}
          address={removal.address}
          onRemoved={(message) => {
            closeRemoval();
            focusHeading();
            toast({ tone: "success", title: message });
          }}
        />
      ) : null}
    </div>
  );
}
