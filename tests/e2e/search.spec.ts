import { escapeRegExp, expect, FIRST_VISIT_TIMEOUT_MS, openPage, test } from "./fixtures";

interface SuggestedProduct {
  name: string;
  slug: string;
}

/** A product tile reads "<maker> <name> [From] <price>": match the name right before its price. */
function tileName(productName: string): RegExp {
  return new RegExp(`${escapeRegExp(productName)}\\s+(?:From\\s+)?\\$`);
}

test.describe("search", () => {
  test("the header search suggests products as you type and opens one", async ({ page }) => {
    const query = "okuri";
    await openPage(page, "/");
    await page.getByRole("banner").getByRole("button", { name: "Search" }).click();
    const overlay = page.getByRole("dialog", { name: /search/i });
    await expect(overlay).toBeVisible();
    const field = overlay.getByRole("searchbox");
    await expect(field).toBeFocused();

    const answered = page.waitForResponse(
      (response) =>
        response.url().includes("/api/search/suggest") && new URL(response.url()).searchParams.get("q") === query,
      { timeout: FIRST_VISIT_TIMEOUT_MS },
    );
    await field.fill(query);
    const { products } = (await (await answered).json()) as { products: SuggestedProduct[] };
    expect(products.length).toBeGreaterThan(0);

    // Every suggested product is offered as a link in the overlay.
    for (const suggested of products) {
      await expect(overlay.getByRole("link", { name: tileName(suggested.name) })).toHaveAttribute(
        "href",
        `/products/${suggested.slug}`,
      );
    }

    const [chosen] = products;
    await overlay.getByRole("link", { name: tileName(chosen.name) }).click();
    await expect(overlay).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/products/${chosen.slug}$`));
    await expect(page.getByRole("main").getByRole("heading", { level: 1, name: chosen.name })).toBeVisible({
      timeout: FIRST_VISIT_TIMEOUT_MS,
    });
  });

  test("the results page lists products for a query", async ({ page }) => {
    const main = await openPage(page, "/search?q=walnut");
    await expect(main.getByRole("heading", { level: 1 })).toContainText("walnut");
    await expect(main.getByRole("searchbox")).toHaveValue("walnut");
    await expect(main.getByRole("status").filter({ hasText: /\b0*[1-9]\d*\s+products?\b/ })).toBeVisible();
    const firstResult = main.getByRole("heading", { level: 2 }).getByRole("link").first();
    await expect(firstResult).toBeVisible();
    await expect(firstResult).toHaveAttribute("href", /^\/products\//);
  });

  test("an empty search shows the start sheet", async ({ page }) => {
    const main = await openPage(page, "/search");
    await expect(main.getByRole("searchbox")).toHaveValue("");
    const popular = main.getByRole("region", { name: /popular/i });
    await expect(popular.getByRole("link").first()).toHaveAttribute("href", /^\/search\?q=/);
    const browse = main.getByRole("region", { name: /categor/i });
    await expect(browse.getByRole("link").first()).toHaveAttribute("href", /^\/shop\//);
  });
});
