import { expect, FIRST_VISIT_TIMEOUT_MS, openPage, openProduct, pickSwatch, PRODUCTS, test } from "./fixtures";

const { sottoOne } = PRODUCTS;

test.describe("browse", () => {
  test("the home page has one main heading and a working hero", async ({ page }) => {
    const main = await openPage(page, "/");
    const heading = main.getByRole("heading", { level: 1 });
    await expect(heading).toHaveCount(1);

    // The hero is the section the page heading names: the flagship, its link and its colourways.
    const heroName = (await heading.textContent())?.trim() ?? "";
    const hero = main.getByRole("region", { name: heroName, exact: true });
    await expect(hero.getByRole("link", { name: new RegExp(sottoOne.name) }).first()).toHaveAttribute(
      "href",
      `/products/${sottoOne.slug}`,
    );
    const stone = hero.getByRole("radiogroup").getByRole("radio", { name: "Stone" });
    await stone.click();
    await expect(stone).toHaveAttribute("aria-checked", "true");
    await expect(hero.getByRole("img", { name: /\bin Stone\b/ })).toBeVisible();
  });

  test("the header's shop menu leads to the whole range", async ({ page }) => {
    await openPage(page, "/");
    const primary = page.getByRole("banner").getByRole("navigation", { name: "Primary" });
    await primary.getByRole("button", { name: "Shop", exact: true }).click();
    const panel = page.getByRole("region", { name: "Shop", exact: true });
    await expect(panel).toBeVisible();
    await panel.getByRole("link", { name: "All products" }).click();

    await expect(page).toHaveURL(/\/shop$/);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(main.getByRole("status").filter({ hasText: /\d+\s+products/ })).toBeVisible();
    await expect(main.getByRole("article").first()).toBeVisible();
  });

  test("a category lists its products and opens one, with breadcrumbs back", async ({ page }) => {
    const main = await openPage(page, `/shop/${sottoOne.categorySlug}`);
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(sottoOne.category);
    const trail = main.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.getByText(sottoOne.category, { exact: true })).toHaveAttribute("aria-current", "page");
    await expect(main.getByRole("status").filter({ hasText: /\d+\s+products?/ })).toBeVisible();

    await main.getByRole("link", { name: sottoOne.name, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/products/${sottoOne.slug}`));
    const top = page.getByRole("main").getByRole("region", { name: sottoOne.name, exact: true });
    await expect(top.getByRole("heading", { level: 1, name: sottoOne.name })).toBeVisible({
      timeout: FIRST_VISIT_TIMEOUT_MS,
    });

    const crumbs = top.getByRole("navigation", { name: "Breadcrumb" });
    await expect(crumbs.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    await expect(crumbs.getByRole("link", { name: "Shop" })).toHaveAttribute("href", "/shop");
    await expect(crumbs.getByText(sottoOne.name, { exact: true })).toHaveAttribute("aria-current", "page");
    await crumbs.getByRole("link", { name: sottoOne.category }).click();
    await expect(page).toHaveURL(new RegExp(`/shop/${sottoOne.categorySlug}$`));
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText(sottoOne.category);
  });

  test("a product page steps through its gallery and switches colour", async ({ page }) => {
    const top = await openProduct(page, sottoOne);
    const gallery = top.getByRole("figure", { name: new RegExp(sottoOne.name) });
    const views = gallery.getByRole("list", { name: "Views" });
    const threeQuarter = views.getByRole("button", { name: "Three-quarter view" });

    await threeQuarter.click();
    await expect(threeQuarter).toHaveAttribute("aria-pressed", "true");
    await expect(views.getByRole("button", { name: "Front view" })).toHaveAttribute("aria-pressed", "false");
    await expect(gallery.getByRole("img", { name: /three-quarter/i })).toBeVisible();
    await gallery.getByRole("button", { name: "Next view" }).click();
    await expect(threeQuarter).toHaveAttribute("aria-pressed", "false");
    await gallery.getByRole("button", { name: "Previous view" }).click();
    await expect(threeQuarter).toHaveAttribute("aria-pressed", "true");

    // A colour is a URL the shopper can share; the stage keeps the angle it was on.
    const colours = top.getByRole("group", { name: /^Colour\b/ });
    const stone = colours.getByRole("radio", { name: "Stone" });
    await pickSwatch(stone);
    await expect(page).toHaveURL(/[?&]color=stone\b/);
    await expect(colours).toHaveAccessibleName(/Stone/);
    await expect(gallery.getByRole("img", { name: /\bin Stone\b.*three-quarter/i })).toBeVisible();
  });
});
