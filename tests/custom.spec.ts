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

test("a custom mesh follows exact room geometry, aperture edits, undo and exploded view", async ({ page }) => {
  const editor = await workspace(page);
  await editor.getByRole("button", { name: "Draw room", exact: true }).click();
  await editor.getByRole("button", { name: "Create room by coordinates" }).click();
  await editor.getByRole("button", { name: "Split view" }).click();
  const mesh = editor.getByLabel("3D mesh triangle count");
  await expect(mesh).toHaveAttribute("data-width", "4.120");
  const prior = await mesh.textContent();
  await editor.getByRole("button", { name: "Add window", exact: true }).click();
  await editor.getByLabel("Attach to wall").selectOption({ label: "Wall 1" });
  await editor.getByRole("button", { name: "Place opening by offset" }).click();
  await expect(mesh).not.toHaveText(prior!);
  await editor.getByRole("button", { name: "Select", exact: true }).click();
  await editor.getByLabel("Inspect object").selectOption({ label: "Room 1" });
  await editor.getByLabel("Width (mm)", { exact: true }).fill("6500");
  await editor.getByRole("button", { name: "Apply room properties" }).click();
  await expect(mesh).toHaveAttribute("data-width", "6.620");
  await editor.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(mesh).toHaveAttribute("data-width", "4.120");
  await editor.getByRole("button", { name: "Add flat roof" }).click();
  await editor.getByLabel("Viewpoint").selectOption("Exploded");
  await expect(editor.getByLabel("Layer spacing")).toBeVisible();
  await expect(mesh).toHaveAttribute("data-width", "4.600");
});

test("custom drafting and project export still work without WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      if (type.startsWith("webgl")) return null;
      return Reflect.apply(original, this, [type, options]);
    } as typeof original;
  });
  const editor = await workspace(page);
  await editor.getByRole("button", { name: "Split view" }).click();
  await expect(editor.getByText("3D preview needs WebGL 2.", { exact: false })).toBeVisible();
  await editor.getByRole("button", { name: "Draw room", exact: true }).click();
  await editor.getByRole("button", { name: "Create room by coordinates" }).click();
  await expect(editor.locator("[data-room]")).toHaveCount(1);
  const [download] = await Promise.all([page.waitForEvent("download"), editor.getByRole("button", { name: "Export project" }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.phelembe\.json$/);
});

test("a custom multi-storey house connects a staircase, an upper opening and a hip roof", async ({ page }) => {
  const editor = await workspace(page);
  await editor.getByRole("button", { name: "Draw room", exact: true }).click();
  await editor.getByLabel("Room width (mm)").fill("8000");
  await editor.getByLabel("Room depth (mm)").fill("7000");
  await editor.getByRole("button", { name: "Create room by coordinates" }).click();
  await editor.getByText("Storeys and reference outlines").click();
  await editor.getByRole("button", { name: "Duplicate floor" }).click();
  await editor.getByLabel("Floor name").fill("First floor");
  await editor.getByRole("button", { name: "Apply floor properties" }).click();
  await expect(editor.getByLabel("Floor", { exact: true })).toContainText("First floor");
  await editor.getByText("Roof sections (0)").click();
  await editor.getByLabel("Roof type").selectOption("Hip");
  await editor.getByRole("button", { name: "Add roof section" }).click();
  await editor.getByLabel("Floor", { exact: true }).selectOption({ label: "Ground floor" });
  await editor.getByRole("button", { name: "Add stairs", exact: true }).click();
  await editor.getByLabel("Stair configuration").selectOption("U-shaped");
  await editor.getByRole("button", { name: "Connect staircase" }).click();
  await expect(editor.locator("[data-stair]")).toHaveCount(1);
  await editor.getByLabel("Floor", { exact: true }).selectOption({ label: "First floor" });
  await expect(editor.locator("[data-stair] polygon[stroke-dasharray]")).toHaveCount(3);
  await editor.getByRole("button", { name: "Split view" }).click();
  await editor.getByLabel("Viewpoint").selectOption("Exploded");
  await expect(editor.getByLabel("3D mesh triangle count")).toHaveAttribute("data-width", "8.600");
});

test("furniture placement, rotation and dragging update the same 2D and 3D objects", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  const editor = await workspace(page);
  await editor.getByRole("button", { name: "Draw room", exact: true }).click();
  await editor.getByRole("button", { name: "Create room by coordinates" }).click();
  await editor.getByRole("button", { name: "Split view" }).click();
  await editor.getByRole("button", { name: "Furniture", exact: true }).click();
  await editor.getByLabel("Furniture catalogue").selectOption({ label: "Dining chair" });
  await editor.getByRole("button", { name: "Place furniture", exact: true }).click();
  const chair = editor.locator('[data-furniture="dining-chair"]');
  const mesh = editor.getByLabel("3D mesh triangle count");
  await expect(chair).toHaveCount(1);
  await expect(mesh).toHaveAttribute("data-furniture-bounds", "1.760 0.015 1.725 2.240 0.935 2.275");
  await editor.getByLabel("Furniture rotation (°)").fill("90");
  await editor.getByRole("button", { name: "Apply furniture properties" }).click();
  await expect(chair).toHaveAttribute("data-rotation", "90");
  await expect(mesh).toHaveAttribute("data-furniture-bounds", "1.725 0.015 1.760 2.275 0.935 2.240");
  const plan = editor.getByRole("img", { name: "Interactive floor plan" });
  await plan.scrollIntoViewIfNeeded();
  await draw(page, plan, [2000, 2000], [3000, 2250]);
  await expect(mesh).toHaveAttribute("data-furniture-bounds", "2.725 0.015 2.010 3.275 0.935 2.490");
  await editor.getByRole("button", { name: "Duplicate furniture" }).click();
  await expect(chair).toHaveCount(2);
  await expect(editor.getByText("2 furniture items with placement warnings")).toBeVisible();
  await editor.getByRole("button", { name: "Delete furniture" }).click();
  await expect(chair).toHaveCount(1);
});
