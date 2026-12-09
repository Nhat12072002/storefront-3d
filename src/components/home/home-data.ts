import "server-only";

import { unstable_rethrow } from "next/navigation";

/**
 * Loads the data of one home section. The home page is the store's front door: when one cached
 * read fails, that section steps aside (its empty state) and the rest of the page still renders.
 * The failure is logged with its section; framework signals are rethrown untouched.
 */
export async function loadSection<T>(section: string, load: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await load();
  } catch (error) {
    unstable_rethrow(error);
    console.error(`Home: the ${section} section could not load its data and is left out.`, error);
    return fallback;
  }
}
