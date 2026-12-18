import { expect, test, type Page } from "@playwright/test";

async function checkPage(page: Page) {
  await page.locator("footer").scrollIntoViewIfNeeded();
  for (const image of await page.locator("main img:visible").all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

for (const width of [320, 375, 768, 1024, 1440]) {
  test(`navigation, images and overflow at ${width}px`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    page.on("response", (response) => { if (response.status() >= 400) errors.push(response.url()); });
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("./");
    await checkPage(page);
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    const mobile = width <= 900;
    for (const [label, target] of [["About", "about"], ["Architecture", "architecture"], ["Construction", "construction"], ["Projects", "projects"], ["Contact", "contact"]]) {
      if (mobile) await page.getByRole("button", { name: "Open menu" }).click();
      await nav.getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`#${target}$`));
      await expect(page.locator(`#${target}`)).toBeInViewport();
    }
    if (mobile) await page.getByRole("button", { name: "Open menu" }).click();
    await nav.getByRole("link", { name: "House Studio" }).click();
    await expect(page).toHaveURL(/house-studio\/$/);
    await expect(page.getByRole("heading", { name: "House Studio", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reset camera" })).toBeVisible();
    await checkPage(page);
    await page.getByRole("group", { name: "Visualisation mode" }).getByRole("button", { name: "Floor Plan", exact: true }).click();
    await expect(page.getByRole("img", { name: "Ground floor conceptual plan" })).toBeVisible();
    await checkPage(page);
    if (mobile) await page.getByRole("button", { name: "Open menu" }).click();
    await nav.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page.getByRole("heading", { name: /From the first line/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Get a Quote" })).toHaveAttribute("href", /^https:\/\/wa.me\/27720890679\?/);
    expect(errors).toEqual([]);
  });
}

test("hero plays one continuous reveal, pauses and restarts", async ({ page }) => {
  await page.goto("./");
  const layer = page.locator(".hero-reveal");
  await expect(layer).toHaveCSS("animation-play-state", "running");
  await expect(layer).toHaveCSS("animation-duration", "11.5s");
  await page.getByRole("button", { name: "Pause hero animation" }).click();
  await expect(layer).toHaveCSS("animation-play-state", "paused");
  await layer.evaluate((element) => { element.getAnimations()[0].currentTime = 7000; });
  await expect(layer).toHaveCSS("--reveal", "-8%");
  await page.getByRole("button", { name: "Play hero animation" }).click();
  await expect(layer).toHaveCSS("animation-play-state", "running");
  await page.getByRole("button", { name: "Watch the Process" }).click();
  await expect(layer).toHaveCSS("--reveal", "108%");
});

test("reduced motion shows a still until playback is requested", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await expect(page.locator(".hero-reveal")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".hero-reveal")).toHaveCSS("mask-image", "none");
  await page.getByRole("button", { name: "Play hero animation" }).click();
  await expect(page.locator(".hero-reveal")).toHaveCSS("animation-play-state", "running");
});

test("gallery enlargement supports arrow keys, Escape and restored focus", async ({ page }) => {
  await page.goto("./");
  const trigger = page.getByRole("button", { name: "Enlarge Contemporary Residence" });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Illustrative design concept")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("heading", { name: "Family Home" })).toBeVisible();
  await dialog.getByRole("button", { name: "Next image" }).click();
  await expect(dialog.getByRole("heading", { name: "Multi-Unit Living" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("configuration changes the render and stays in sync with plan, exploded view and quote", async ({ page }) => {
  await page.goto("house-studio/");
  const model = page.locator("canvas");
  await expect(page.getByRole("button", { name: "Reset camera" })).toBeVisible();
  async function renderedChange(change: () => Promise<unknown>) {
    const before = await model.screenshot();
    await change();
    expect((await model.screenshot()).equals(before)).toBe(false);
  }
  const select = (name: string, choice: string) => page.getByRole("group", { name, exact: true }).getByRole("radio", { name: choice, exact: true }).check();
  await renderedChange(() => select("Bedrooms", "5"));
  await renderedChange(() => select("Storeys", "2"));
  await renderedChange(() => select("Roof", "Pitched"));
  await renderedChange(() => select("Exterior finish", "Timber"));
  await renderedChange(() => select("Lighting", "Night"));
  await renderedChange(() => page.getByRole("button", { name: "Orbit left" }).click());
  await renderedChange(() => page.getByRole("button", { name: "Zoom in" }).click());
  await renderedChange(() => model.press("Home"));
  await renderedChange(() => model.press("ArrowRight"));
  await renderedChange(() => page.getByRole("button", { name: "Exploded View" }).click());
  await expect(model).toHaveAccessibleName("Exploded structural model");
  await page.getByRole("group", { name: "Visualisation mode" }).getByRole("button", { name: "Floor Plan", exact: true }).click();
  await expect(page.locator("[data-room^=Bedroom]")).toHaveCount(5);
  await expect(page.getByRole("img", { name: "Upper floor conceptual plan" })).toBeVisible();
  const link = await page.getByRole("link", { name: "Request a Studio Quote" }).getAttribute("href");
  const url = new URL(link!);
  expect(url.origin + url.pathname).toBe("https://wa.me/27720890679");
  expect(url.searchParams.get("text")).toContain("Bedrooms: 5\nStoreys: 2\nRoof: Pitched\nExterior finish: Timber\nLighting preview: Night");
  await select("Bedrooms", "2");
  await select("Storeys", "1");
  await expect(page.locator("[data-room^=Bedroom]")).toHaveCount(2);
  await expect(page.getByRole("img", { name: "Upper floor conceptual plan" })).toHaveCount(0);
});

test("WebGL fallback still offers configurable floor plans", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      if (type.startsWith("webgl")) return null;
      return Reflect.apply(original, this, [type, options]);
    } as typeof original;
  });
  await page.goto("house-studio/");
  await expect(page.getByText("3D is unavailable on this device.")).toBeVisible();
  await checkPage(page);
  await page.getByRole("button", { name: "View the interactive floor plan" }).click();
  await expect(page.locator("[data-room^=Bedroom]")).toHaveCount(3);
});
