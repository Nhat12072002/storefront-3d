"use client";

import { AlertCircle, Check } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore, useTransition } from "react";

import { setReviewStatusAction } from "@/actions/admin/engagement";
import { focusWhenSettled } from "@/components/admin/kit/focus";
import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import type { ReviewStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

/*
 * The moderation note: one line above the reviews table that says what the last change did and, for
 * a one-click change, offers its undo. It takes the focus after every change, so a keyboard or
 * screen-reader user hears the outcome where they work and reaches the undo with one Tab, instead of
 * chasing a toast at the end of the page. The rows report into it through a small module store.
 */

export const REVIEW_OFFLINE_MESSAGE = "The change could not be sent. Check your connection and try again.";

/** An undo is conditional: it applies only while the review still has the status it is undoing. */
export interface ReviewUndo {
  reviewId: string;
  /** The status the change replaced: where the undo goes back to. */
  status: ReviewStatus;
  /** The status the change set: the undo is refused if the review no longer has it. */
  from: ReviewStatus;
}

export interface ReviewNote {
  /** Grows with every note, so the same words twice still move the focus. */
  id: number;
  tone: "success" | "error";
  message: string;
  undo?: ReviewUndo;
}

type Listener = () => void;

let current: ReviewNote | null = null;
let noteCount = 0;
const listeners = new Set<Listener>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getNote(): ReviewNote | null {
  return current;
}

function getServerNote(): ReviewNote | null {
  return null;
}

/** Report a change (or a refusal) in the note, which then takes the focus. */
export function showReviewNote(note: Omit<ReviewNote, "id">): void {
  noteCount += 1;
  current = { ...note, id: noteCount };
  emit();
}

function clearReviewNote(): void {
  if (current === null) return;
  current = null;
  emit();
}

/**
 * Send a status change and report it in the note. `undoable`: offer the undo when the change wrote
 * something (one-click changes; the undo itself and a confirmed reject do not offer one).
 */
export async function sendReviewStatus(
  change: { reviewId: string; status: ReviewStatus; from?: ReviewStatus },
  undoable: boolean,
): Promise<void> {
  try {
    const result = await setReviewStatusAction(change);
    if (!result.ok) {
      showReviewNote({ tone: "error", message: result.error.message });
      return;
    }
    const { status, previous, changed } = result.data;
    const undo = undoable && changed ? { reviewId: change.reviewId, status: previous, from: status } : undefined;
    showReviewNote({ tone: "success", message: result.message ?? "Review updated.", undo });
  } catch {
    showReviewNote({ tone: "error", message: REVIEW_OFFLINE_MESSAGE });
  }
}

const TONE_ICONS = { success: Check, error: AlertCircle } as const;
/** The rule down the note's edge and its icon take the tone; the words stay in the text colour. */
const TONE_CLASSES = {
  success: { rule: "border-success", icon: "text-success" },
  error: { rule: "border-error", icon: "text-error" },
} as const;

export interface ReviewNoteLineProps {
  /** The list's search, filters, sort and page: a note about another view is cleared. */
  listKey: string;
}

export function ReviewNoteLine({ listKey }: ReviewNoteLineProps) {
  const note = useSyncExternalStore(subscribe, getNote, getServerNote);
  const [isUndoing, startUndo] = useTransition();
  const messageRef = useRef<HTMLParagraphElement>(null);
  // The note shown when the list mounted is not news: only a later one takes the focus.
  const seenIdRef = useRef(note?.id ?? 0);

  useEffect(() => {
    clearReviewNote();
  }, [listKey]);

  useEffect(() => {
    if (!note || note.id === seenIdRef.current) return;
    seenIdRef.current = note.id;
    focusWhenSettled(() => messageRef.current);
  }, [note]);

  if (!note) return null;
  const Icon = TONE_ICONS[note.tone];
  const { undo } = note;

  return (
    <div className={cn("mb-4 flex flex-wrap items-center gap-x-4 border-l-2 pl-3", TONE_CLASSES[note.tone].rule)}>
      <p
        ref={messageRef}
        tabIndex={-1}
        className="flex items-start gap-2 py-2 text-small text-fg focus-visible:outline-offset-4"
      >
        <Icon {...ICON_PROPS} className={cn("mt-1 size-4 shrink-0", TONE_CLASSES[note.tone].icon)} />
        {note.message}
      </p>
      {undo ? (
        <Button
          variant="ghost"
          size="sm"
          isMagnetic={false}
          isLoading={isUndoing}
          onClick={() => {
            if (isUndoing) return;
            startUndo(() => sendReviewStatus(undo, false));
          }}
        >
          Undo
        </Button>
      ) : null}
    </div>
  );
}
