/**
 * Values the help pages accept from their link (`/track-order?order=`, `/contact?topic=&order=`).
 * A value that is not well formed is dropped, so a form never opens with a broken default.
 */
import { isOrderNumber, normalizeOrderNumber } from "@/domain/orders";
import { CONTACT_TOPICS, type ContactTopic } from "@/lib/validation/engagement";

type SearchParamValue = string | string[] | undefined;

function firstValue(value: SearchParamValue): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** "sot-7k4p2q " becomes "SOT-7K4P2Q"; anything that is not an order number becomes "". */
export function orderNumberFromLink(value: SearchParamValue): string {
  const orderNumber = normalizeOrderNumber(firstValue(value));
  return isOrderNumber(orderNumber) ? orderNumber : "";
}

/** One of CONTACT_TOPICS, or "" (no topic chosen). */
export function contactTopicFromLink(value: SearchParamValue): ContactTopic | "" {
  const topic = firstValue(value);
  return CONTACT_TOPICS.find((option) => option.value === topic)?.value ?? "";
}
