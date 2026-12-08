/**
 * Payment provider contract.
 *
 * A provider moves money (or, for the demo, says clearly that none moves). It never touches the
 * database: the checkout and order services record what a provider reports, so every provider is
 * swappable and testable on its own.
 */
import type { PaymentProvider as PaymentProviderKind } from "@/generated/prisma/enums";
import type { Money } from "@/lib/money";
import type { PaymentModeDTO } from "@/types/order";

export type { PaymentProviderKind };

/** What a provider needs to collect the payment of one order. */
export interface PaymentRequest {
  orderId: string;
  orderNumber: string;
  /** Grand total in cents, exactly as stored on the order. */
  amount: Money;
  /** ISO 4217, uppercase (the order's currency). */
  currency: string;
  email: string;
  /** Absolute URL the shopper returns to after paying on a hosted page. */
  successUrl: string;
  /** Absolute URL the shopper returns to after leaving a hosted page without paying. */
  cancelUrl: string;
  /** Opaque values a provider hands back with its webhook events (order id, cart id). */
  metadata: Record<string, string>;
}

export type PaymentStartResult =
  /** The money is taken now (for the demo provider: the order is confirmed without any payment). */
  | { kind: "captured"; reference: string; method: string }
  /** Refused now; nothing was taken. `reason` is safe to show to the shopper. */
  | { kind: "declined"; reference: string; method: string; reason: string }
  /** The shopper must finish on the provider's page; the outcome arrives later by webhook. */
  | { kind: "redirect"; reference: string; method: string; redirectUrl: string };

/** Outcome of a refund or a void. `reason` is safe to show to an administrator. */
export type PaymentOperationResult = { ok: true } | { ok: false; reason: string };

export interface PaymentProvider {
  readonly kind: PaymentProviderKind;
  /** Labels for the payment step at checkout. */
  getMode(): PaymentModeDTO;
  /**
   * Start collecting the payment of a freshly placed order. Throws only on infrastructure failures
   * (network, configuration); a refused payment is a `declined` result.
   */
  startPayment(request: PaymentRequest): Promise<PaymentStartResult>;
  /** Give back the money of a captured payment, identified by the reference `startPayment` returned. */
  refundPayment(reference: string): Promise<PaymentOperationResult>;
  /** Stop an attempt that is not paid yet, so it can no longer be paid. */
  voidPayment(reference: string): Promise<PaymentOperationResult>;
}
