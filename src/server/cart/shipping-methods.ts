import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";

import {
  formatArrivalLabel,
  resolveShippingPrice,
  shipsTo,
  type ShippingPriceContext,
  type ShippingRate,
} from "@/domain/shipping";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { Money } from "@/lib/money";
import { CacheTags } from "@/server/cache-tags";
import type { ShippingMethodDTO } from "@/types/cart";

/** One active shipping method with its country list parsed. */
export interface ShippingMethodRecord extends ShippingRate {
  id: string;
  code: string;
  name: string;
  description: string;
  minDays: number;
  maxDays: number;
  /** ISO codes, or ["*"] for everywhere. */
  countries: string[];
}

export const shippingMethodSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  price: true,
  freeOver: true,
  minDays: true,
  maxDays: true,
  countries: true,
  isActive: true,
} satisfies Prisma.ShippingMethodSelect;

type ShippingMethodRow = Prisma.ShippingMethodGetPayload<{ select: typeof shippingMethodSelect }>;

const countriesSchema = z.array(z.string().trim().min(1));

/** The Json column is not checked by the database; a broken list ships nowhere rather than everywhere. */
export function toShippingMethodRecord(row: ShippingMethodRow): ShippingMethodRecord {
  const countries = countriesSchema.safeParse(row.countries);
  if (!countries.success) console.warn(`[cart] Shipping method "${row.code}" has an invalid country list.`);
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    price: row.price,
    freeOver: row.freeOver,
    minDays: row.minDays,
    maxDays: row.maxDays,
    countries: countries.success ? countries.data : [],
  };
}

/**
 * Active methods in display order. Shared by every visitor, so it is cached and tagged
 * `CacheTags.shippingMethods`; whoever edits a method expires that tag. Checkout re-reads the chosen
 * method uncached inside its transaction, so a missed expiry can never change what an order costs.
 */
export async function getActiveShippingMethods(): Promise<ShippingMethodRecord[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.shippingMethods);

  const rows = await db.shippingMethod.findMany({
    where: { isActive: true },
    orderBy: [{ position: "asc" }, { price: "asc" }, { code: "asc" }],
    select: shippingMethodSelect,
  });
  return rows.map(toShippingMethodRecord);
}

export function methodsForCountry(
  methods: readonly ShippingMethodRecord[],
  country: string,
): ShippingMethodRecord[] {
  return methods.filter((method) => shipsTo(method.countries, country));
}

export function toShippingMethodDTO(
  method: ShippingMethodRecord,
  context: ShippingPriceContext,
  now: Date,
): ShippingMethodDTO {
  const price: Money = resolveShippingPrice(method, context);
  return {
    id: method.id,
    code: method.code,
    name: method.name,
    description: method.description,
    price,
    basePrice: method.price,
    isFree: price === 0,
    minDays: method.minDays,
    maxDays: method.maxDays,
    etaLabel: formatArrivalLabel(now, method.minDays, method.maxDays),
  };
}
