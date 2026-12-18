import { expect, test, type Locator, type Page } from "@playwright/test";

async function drawingPoint(plan: Locator, x: number, y: number) {
  return plan.evaluate((element: SVGSVGElement, point) => {
    const result = new DOMPoint(point.x, point.y).matrixTransform(element.getScreenCTM()!);
    return { x: result.x, y: result.y };
  }, { x, y });
}

async function draw(page: Page, plan: Locator, from: [number, number], to: [number, number]) {
  const a = await drawingPoint(plan, ...from);
  const b = await drawingPoint(plan, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}

async function workspace(page: Page) {
  await page.goto("house-studio/");
  await page.getByRole("button", { name: "Custom Design", exact: true }).click();
  return page.getByRole("region", { name: "Custom Design workspace" });
}

test("Quick Design converts into an editable document without changing the preset", async ({ page }) => {
  await page.goto("house-studio/");
  await page.getByRole("radio", { name: "5", exact: true }).check();
  await page.getByRole("button", { name: "Customise this floor plan" }).click();
  const workspace = page.getByRole("region", { name: "Custom Design workspace" });
  await expect(workspace.locator("[data-room^=Bedroom]")).toHaveCount(5);
  await workspace.getByLabel("Inspect object").selectOption({ label: "Bedroom 1" });
  await page.getByLabel("Room name", { exact: true }).fill("Guest room");
  await page.getByRole("button", { name: "Apply room properties" }).click();
  await expect(workspace.locator("[data-room='Guest room']")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(workspace.locator("[data-room='Bedroom 1']")).toHaveCount(1);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(workspace.locator("[data-room='Guest room']")).toHaveCount(1);
  await page.getByRole("button", { name: "Quick Design", exact: true }).click();
  await expect(page.getByRole("radio", { name: "5", exact: true })).toBeChecked();
});

test("blank plan supports room dragging, a shared wall, precise dimensions, openings and undo/redo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  const editor = await workspace(page);
  const plan = editor.getByRole("img", { name: "Interactive floor plan" });
  await editor.getByRole("button", { name: "Draw room", exact: true }).click();
  await plan.scrollIntoViewIfNeeded();
  await draw(page, plan, [0, 0], [4000, 3500]);
  await expect(plan.locator("[data-room]")).toHaveCount(1);
  await editor.getByLabel("Start X (mm)").fill("4000");
  await editor.getByLabel("New room name").fill("Dining room");
  await editor.getByRole("button", { name: "Create room by coordinates" }).click();
  await expect(plan.locator("[data-room]")).toHaveCount(2);
  await expect(plan.locator("[data-wall]")).toHaveCount(7);
  await editor.getByRole("button", { name: "Select", exact: true }).click();
  await editor.getByLabel("Inspect object").selectOption({ label: "Dining room" });
  await editor.getByLabel("Width (mm)", { exact: true }).fill("4500");
  await editor.getByRole("button", { name: "Apply room properties" }).click();
  await expect(editor.getByText("Total room area: 29.75 m²")).toBeVisible();
  await editor.getByRole("button", { name: "Add door", exact: true }).click();
  await editor.getByLabel("Attach to wall").selectOption({ label: "Wall 2" });
  await editor.getByRole("button", { name: "Place opening by offset" }).click();
  await expect(plan.locator("[data-opening] path")).toHaveCount(1);
  await editor.getByRole("button", { name: "Add window", exact: true }).click();
  await editor.getByLabel("Attach to wall").selectOption({ label: "Wall 1" });
  await editor.getByRole("button", { name: "Place opening by offset" }).click();
  await expect(plan.locator("[data-opening]")).toHaveCount(2);
  await editor.getByRole("button", { name: "Place opening by offset" }).click();
  await expect(editor.getByRole("alert")).toContainText("doesn't fit");
  await editor.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(plan.locator("[data-opening]")).toHaveCount(1);
  await editor.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(plan.locator("[data-opening]")).toHaveCount(2);
});

test("L-shaped room and shared wall changes keep both room outlines exact", async ({ page }) => {
  const editor = await workspace(page);
  const plan = editor.getByRole("img", { name: "Interactive floor plan" });
  await editor.getByRole("button", { name: "Polygon room" }).click();
  await editor.getByLabel("Corners (X, Y in mm)").fill("0,0\n5000,0\n5000,2000\n2000,2000\n2000,5000\n0,5000");
  await editor.getByLabel("New room name").fill("L-shaped lounge");
  await editor.getByRole("button", { name: "Create room by coordinates" }).click();
  await editor.getByRole("button", { name: "Draw room", exact: true }).click();
  await editor.getByLabel("Start X (mm)").fill("2000");
  await editor.getByLabel("Start Y (mm)").fill("2000");
  await editor.getByLabel("Room width (mm)").fill("3000");
  await editor.getByLabel("Room depth (mm)").fill("3000");
  await editor.getByRole("button", { name: "Create room by coordinates" }).click();
  await expect(editor.getByText("Total room area: 25.00 m²")).toBeVisible();
  await editor.getByRole("button", { name: "Select", exact: true }).click();
  const corner = editor.getByLabel("Inspect object").locator("option").filter({ hasText: "(2000, 2000)" });
  await editor.getByLabel("Inspect object").selectOption(await corner.getAttribute("value") ?? "");
  await editor.getByLabel("Vertex X (mm)").fill("1500");
  await editor.getByRole("button", { name: "Apply vertex position" }).click();
  const polygons = await plan.locator("[data-room] polygon").evaluateAll((items) => items.map((item) => item.getAttribute("points")));
  expect(polygons.every((polygon) => polygon?.includes("1500,2000"))).toBe(true);
  await expect(editor.getByText("Total room area: 25.00 m²")).toBeVisible();
});

for (const width of [320, 375, 768, 1024, 1440, 1920]) {
  test(`custom workspace remains within ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const editor = await workspace(page);
    await expect(editor.getByRole("img", { name: "Interactive floor plan" })).toBeVisible();
    await editor.getByRole("button", { name: "Expand workspace" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await editor.getByRole("button", { name: "Return to studio width" }).click();
    await editor.getByRole("button", { name: "Draw room", exact: true }).click();
    await editor.getByRole("button", { name: "Create room by coordinates" }).click();
    await expect(editor.getByText("Floor area: 14.00 m²")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
  });
}
