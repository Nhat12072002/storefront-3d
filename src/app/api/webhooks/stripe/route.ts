import { revalidateTag } from "next/cache";

import { parseStripeWebhook, readStripeWebhookSecret, type StripePaymentEvent } from "@/lib/payments";
import { CacheTags, productTags } from "@/server/cache-tags";
import { handleStripePaymentEvent } from "@/server/checkout";

/**
 * Stripe webhook (`routes.api.stripeWebhook()`). Subscribe the endpoint to checkout.session.completed,
 * checkout.session.async_payment_succeeded, checkout.session.async_payment_failed,
 * checkout.session.expired and charge.refunded, and put its signing secret in STRIPE_WEBHOOK_SECRET.
 *
 * Answers: 200 once the event is applied (or deliberately ignored), 400 for a payload that is not a
 * genuine Stripe event, 503 while webhooks are not configured, 500 on an unexpected failure so Stripe
 * delivers the event again later.
 */
const SIGNATURE_HEADER = "stripe-signature";

function verify(payload: string, signature: string, secret: string): StripePaymentEvent | null {
  try {
    return parseStripeWebhook(payload, signature, secret);
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  const secret = readStripeWebhookSecret();
  if (!secret) return Response.json({ error: "Stripe webhooks are not configured." }, { status: 503 });
  const signature = request.headers.get(SIGNATURE_HEADER);
  if (!signature) return Response.json({ error: "Missing Stripe signature." }, { status: 400 });

  // The signature covers the exact bytes Stripe sent, so the body is read as text, never re-serialised.
  const event = verify(await request.text(), signature, secret);
  if (!event) return Response.json({ error: "Invalid Stripe signature." }, { status: 400 });

  try {
    const outcome = await handleStripePaymentEvent(event);
    if (outcome.changed) {
      revalidateTag(CacheTags.orders, "max");
      for (const slug of outcome.restockedProductSlugs) {
        for (const tag of productTags(slug)) revalidateTag(tag, "max");
      }
    }
    return Response.json({ received: true });
  } catch (error) {
    console.error("[webhooks/stripe] The event could not be applied.", { kind: event.kind, error });
    return Response.json({ error: "The event could not be applied." }, { status: 500 });
  }
}
