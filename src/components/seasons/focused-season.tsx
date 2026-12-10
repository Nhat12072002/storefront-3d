import { connection } from "next/server";

import { getStoreSeason } from "@/server/seasons";

import { SeasonStage } from "./season-stage";

/**
 * The season in checkout and the admin, which take its effect only and only where the season was
 * opted in. Read at request time (the layouts render it under <Suspense>), so neither shell nor its
 * revalidation changes; the read itself is cached, and the effect never shows before the page.
 */
export async function FocusedSeason({ previews }: { previews: boolean }) {
  await connection();
  const season = await getStoreSeason();
  return <SeasonStage live={season} scope="focused" previews={previews} />;
}
