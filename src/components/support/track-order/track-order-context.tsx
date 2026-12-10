"use client";

import { createContext, startTransition, use, useActionState, type FormEvent, type ReactNode } from "react";

import { trackOrderAction } from "@/actions/orders";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";
import type { OrderTrackingDTO } from "@/types/order";

export type TrackOrderState = FormState<OrderTrackingDTO>;

interface TrackOrderContextValue {
  /** The server's last answer: idle, a refused lookup, or the order that was found. */
  state: TrackOrderState;
  /** For `<form action>`, so the form posts before hydration too. */
  formAction: (formData: FormData) => void;
  isPending: boolean;
  /** For `<form onSubmit>` once hydrated. */
  handleSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

const TrackOrderContext = createContext<TrackOrderContextValue | null>(null);

/**
 * Holds the order lookup (trackOrderAction through useActionState) for the form and the result,
 * which sit in different parts of the page. Once hydrated, a submit goes through a transition
 * instead of the form action, so React does not reset the fields after a refused attempt.
 */
export function TrackOrderProvider({ children }: { children: ReactNode }) {
  const [state, formAction, isPending] = useActionState<TrackOrderState, FormData>(trackOrderAction, IDLE_FORM_STATE);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return <TrackOrderContext value={{ state, formAction, isPending, handleSubmit }}>{children}</TrackOrderContext>;
}

export function useTrackOrder(): TrackOrderContextValue {
  const context = use(TrackOrderContext);
  if (!context) throw new Error("useTrackOrder must be used inside <TrackOrderProvider>.");
  return context;
}
