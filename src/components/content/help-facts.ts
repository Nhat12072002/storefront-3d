import "server-only";

import type { HelpFacts } from "@/content/facts";
import { getActiveShippingMethods } from "@/server/cart";

/**
 * What the help pages need from the database: the shipping methods checkout charges. The read is
 * cached and tagged with the shipping methods, so the pages follow an edit as soon as it is expired.
 */
export async function loadHelpFacts(): Promise<HelpFacts> {
  const methods = await getActiveShippingMethods();
  return {
    shippingMethods: methods.map(({ code, name, description, price, freeOver, minDays, maxDays, countries }) => ({
      code,
      name,
      description,
      price,
      freeOver,
      minDays,
      maxDays,
      countries,
    })),
  };
}
