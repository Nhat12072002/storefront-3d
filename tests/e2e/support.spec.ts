import { expect, FIRST_VISIT_TIMEOUT_MS, openPage, test, uniqueEmail } from "./fixtures";

const CONTENT_PAGES = ["/about", "/faq", "/contact", "/policies/shipping"] as const;

test.describe("support and content", () => {
  for (const path of CONTENT_PAGES) {
    test(`${path} renders one main heading`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(main.getByRole("heading", { level: 1 })).not.toHaveText("");
    });
  }

  test("the contact form shows its field errors, then sends", async ({ page }) => {
    const main = await openPage(page, "/contact");
    const send = main.getByRole("button", { name: /send the message/i });
    const name = main.getByRole("textbox", { name: "Name", exact: true });
    const email = main.getByRole("textbox", { name: "Email", exact: true });
    const message = main.getByRole("textbox", { name: "Message", exact: true });

    await send.click();
    await expect(name).toHaveAttribute("aria-invalid", "true", { timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(name).toBeFocused();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(message).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAccessibleDescription(/\S/);
    await expect(main.getByRole("alert")).toBeVisible();

    await name.fill("Test Runner");
    await email.fill(uniqueEmail("contact"));
    // The topic cards are labels around their radios: pick one as a visitor does, by its title.
    await main.getByText("Product advice", { exact: true }).click();
    await expect(main.getByRole("radio", { name: /^Product advice/ })).toBeChecked();
    await message.fill("Which stand suits the Sotto One? Sent by the end-to-end suite.");
    await send.click();

    await expect(main.getByRole("status").filter({ hasText: /\S/ })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(send).toBeHidden();
    await expect(main.getByRole("alert")).toHaveCount(0);
  });

  test("the sitemap and robots.txt answer", async ({ request }) => {
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()["content-type"]).toContain("xml");
    const urls = await sitemap.text();
    expect(urls).toContain("<urlset");
    expect(urls).toContain("/products/sotto-one</loc>");

    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(robots.headers()["content-type"]).toContain("text/plain");
    const rules = await robots.text();
    expect(rules).toMatch(/user-agent:\s*\*/i);
    expect(rules).toMatch(/sitemap:\s*\S+\/sitemap\.xml/i);
  });
});
