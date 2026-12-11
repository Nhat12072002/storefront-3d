import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { SeasonStage } from "@/components/seasons/season-stage";
import { DEFAULT_APPEARANCE } from "@/domain/appearance";
import { DEFAULT_SEASONS, toStoreSeason } from "@/domain/seasons";

/**
 * The season stage as the server renders it. Its HTML must not depend on the path: the path a
 * server render sees cannot be trusted. On Vercel, a home page whose static shell was regenerated
 * at runtime rendered with a path other than "/", left the effect's canvas out, and the browser,
 * which drew it on "/", failed to hydrate (React error #418). The effect renders in the browser
 * only, right after hydration.
 */

const navigation = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));

const christmas = toStoreSeason(
  { id: "christmas", season: DEFAULT_SEASONS.seasons.christmas, source: "scheduled" },
  DEFAULT_APPEARANCE,
);
const SCOPES = ["store", "focused"] as const;
const PATHS = ["/index", "/shop", "/products/sotto-one", "/checkout", "/admin", "/dev/three"];

function serverHtml(pathname: string, scope: (typeof SCOPES)[number]): string {
  navigation.pathname = pathname;
  return renderToString(createElement(SeasonStage, { live: christmas, scope, previews: true }));
}

describe("SeasonStage on the server", () => {
  it("leaves the effect to the browser, even where the season draws one", () => {
    expect(christmas.effect).toBe("snow");
    expect(christmas.pages).toContain("home");
    for (const scope of SCOPES) {
      const html = serverHtml("/", scope);
      expect(html).not.toContain("data-season-canvas");
      expect(html).not.toContain("<canvas");
    }
  });

  it("renders the same HTML whatever path the server sees", () => {
    for (const scope of SCOPES) {
      const home = serverHtml("/", scope);
      for (const pathname of PATHS) expect(serverHtml(pathname, scope), `${scope} on ${pathname}`).toBe(home);
    }
  });
});
