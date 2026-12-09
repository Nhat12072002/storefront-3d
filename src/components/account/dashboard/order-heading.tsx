"use client";

import { useEffect, useRef } from "react";

import type { OrderStatus } from "@/generated/prisma/enums";

export interface OrderHeadingProps {
  number: string;
  status: OrderStatus;
}

/**
 * The order number as the page's display heading, under a mono "Order" label. When the status
 * changes while the page is open (the customer cancelled it), focus moves here: the control they
 * used is gone, and the heading is where the updated order starts.
 */
export function OrderHeading({ number, status }: OrderHeadingProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  const shownStatusRef = useRef(status);

  useEffect(() => {
    if (shownStatusRef.current === status) return;
    shownStatusRef.current = status;
    ref.current?.focus();
  }, [status]);

  return (
    <h1 ref={ref} tabIndex={-1} data-focus-target="" className="text-display">
      <span className="mb-4 block type-label text-fg-muted md:mb-5">Order</span>
      <span className="block">{number}</span>
    </h1>
  );
}
