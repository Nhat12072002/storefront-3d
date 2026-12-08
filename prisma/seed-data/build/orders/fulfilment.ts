/**
 * Who carries a parcel, its tracking number, and the notes customers leave at checkout.
 *
 * Orders to the United States and Canada leave a US warehouse; everything else leaves the studio's
 * stock room in Copenhagen. That is why standard parcels outside North America travel with PostNord
 * and carry a Danish postal tracking number.
 */
import type { ShippingMethodCode } from "../../shipping";
import type { Rng } from "../../support/random";

export interface Shipment {
  carrier: string;
  trackingNumber: string;
}

type CarrierCode = "usps" | "ups" | "postnord" | "dhl-express";

const CARRIER_NAMES: Readonly<Record<CarrierCode, string>> = {
  usps: "USPS",
  ups: "UPS",
  postnord: "PostNord",
  "dhl-express": "DHL Express",
};

const NORTH_AMERICA: ReadonlySet<string> = new Set(["US", "CA"]);

/** The store's own UPS account: every UPS tracking number of one shipper starts with it. */
const UPS_SHIPPER_NUMBER = "8V2E41";
/** UPS service codes: 03 ground, 11 standard (to Canada), 02 second day air, 01 next day air. */
const UPS_SERVICE_BY_METHOD: Readonly<Record<ShippingMethodCode, string>> = { standard: "03", express: "02", "next-day": "01" };
const UPS_CANADA_STANDARD_SERVICE = "11";
const USPS_PREFIX = "9400";
/** UPU S10 parcel numbers: two letters, eight digits, a check digit, then the country of posting. */
const S10_SERVICE_LETTERS = ["CP", "CX", "LX"] as const;
const S10_WEIGHTS = [8, 6, 4, 2, 3, 5, 9, 7] as const;
const S10_ORIGIN = "DK";

function digits(count: number, rng: Rng): string {
  return Array.from({ length: count }, () => String(rng.int(0, 9))).join("");
}

function s10CheckDigit(serial: string): number {
  const sum = S10_WEIGHTS.reduce((total, weight, index) => total + weight * Number(serial[index]), 0);
  const check = 11 - (sum % 11);
  if (check === 10) return 0;
  if (check === 11) return 5;
  return check;
}

function carrierFor(country: string, method: ShippingMethodCode): CarrierCode {
  if (NORTH_AMERICA.has(country)) return country === "US" && method === "standard" ? "usps" : "ups";
  return method === "standard" ? "postnord" : "dhl-express";
}

function trackingNumberFor(carrier: CarrierCode, country: string, method: ShippingMethodCode, rng: Rng): string {
  switch (carrier) {
    case "usps":
      return `${USPS_PREFIX}${digits(18, rng)}`;
    case "ups": {
      const service = country === "CA" && method === "standard" ? UPS_CANADA_STANDARD_SERVICE : UPS_SERVICE_BY_METHOD[method];
      return `1Z${UPS_SHIPPER_NUMBER}${service}${digits(8, rng)}`;
    }
    case "postnord": {
      const serial = digits(8, rng);
      return `${rng.pick(S10_SERVICE_LETTERS)}${serial}${s10CheckDigit(serial)}${S10_ORIGIN}`;
    }
    case "dhl-express":
      return digits(10, rng);
  }
}

/** @param country ISO code of the destination */
export function planShipment(country: string, method: ShippingMethodCode, rng: Rng): Shipment {
  const carrier = carrierFor(country, method);
  return { carrier: CARRIER_NAMES[carrier], trackingNumber: trackingNumberFor(carrier, country, method, rng) };
}

/**
 * The timeline line the order service writes when staff add tracking details. Same wording as
 * describeTracking in src/server/orders/transition.ts, which is server-only and cannot be imported here.
 */
export function trackingMessage(shipment: Shipment): string {
  return `Tracking number ${shipment.trackingNumber} (${shipment.carrier})`;
}

const CUSTOMER_NOTE_CHANCE = 0.08;

const CUSTOMER_NOTES = [
  "Please leave the parcel with the concierge.",
  "If nobody answers, the neighbours on the ground floor can take it.",
  "It is a gift, so please leave the receipt out of the box.",
  "Side door, please. The front bell does not work.",
  "Please deliver after 5 pm on weekdays.",
  "Safe place: the bike shed behind the gate.",
  "The building has a parcel locker in the lobby. Please use it if I am out.",
  "No rush. I am away until the end of next week.",
  "Ring twice. The intercom takes a moment to connect.",
  "Birthday present. A plain outer box would be appreciated.",
] as const;

/** About one checkout in twelve comes with a note for the courier or the packer. */
export function pickCustomerNote(rng: Rng): string | null {
  return rng.chance(CUSTOMER_NOTE_CHANCE) ? rng.pick(CUSTOMER_NOTES) : null;
}
