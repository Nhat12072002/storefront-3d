"use client";

import { useState } from "react";

import { addOrderNoteAction } from "@/actions/admin/orders";
import { FormNotice, useActionForm } from "@/components/account/form-notice";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast-store";
import type { FormState } from "@/types/action";

const NOTE_ADDED_FALLBACK_MESSAGE = "Note added.";

export interface OrderNoteFormProps {
  orderId: string;
  /** ORDER_FIELD_LIMITS.note, passed from the server so the browser does not load the schemas. */
  maxLength: number;
}

/**
 * Writes an internal note on the order's timeline: what was agreed with the customer, why a parcel
 * waits. Staff see it, the customer never does. Once added, the field empties, a toast confirms, and
 * the timeline under it re-renders with the note on top.
 */
export function OrderNoteForm({ orderId, maxLength }: OrderNoteFormProps) {
  const [note, setNote] = useState("");
  const addNote = async (previous: FormState, formData: FormData): Promise<FormState> => {
    const next = await addOrderNoteAction(previous, formData);
    if (next.status === "success") {
      setNote("");
      toast({ tone: "success", title: next.message ?? NOTE_ADDED_FALLBACK_MESSAGE });
    }
    return next;
  };
  const { state, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage } =
    useActionForm(addNote);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <Field
        label="Internal note"
        hint="Only staff see it. It goes on the timeline below."
        error={fieldError("note")}
      >
        <Textarea
          name="note"
          rows={3}
          value={note}
          maxLength={maxLength}
          onChange={(event) => setNote(event.target.value)}
          className="min-h-24"
        />
      </Field>
      <div className="flex items-center justify-between gap-4">
        <span aria-hidden="true" className="type-figure text-caption text-fg-muted">
          {note.length}/{maxLength}
        </span>
        <Button type="submit" variant="secondary" size="sm" isMagnetic={false} isLoading={isPending}>
          Add note
        </Button>
      </div>
      {noticeMessage && state.status === "error" ? (
        <FormNotice ref={noticeRef} tone="error">
          {noticeMessage}
        </FormNotice>
      ) : null}
    </form>
  );
}
