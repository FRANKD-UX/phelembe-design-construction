import { readFile } from "node:fs/promises";
import { loadavg } from "node:os";
import { basename, join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { addOpening, mergeWalls, rectangle, splitWall } from "../lib/studio/commands";
import { blankBuilding, blankLevel, type BuildingDocument } from "../lib/studio/document";
import { levelMesh, roofMesh } from "../lib/studio/mesh";
import { buildingStairs } from "../lib/studio/storeys";
import { addRoom } from "../lib/studio/topology";
import { serializeDocument, validateDocument } from "../lib/studio/validation";

function profileFixture() {
  let serial = 0;
  const id = () => `profile-${++serial}`;
  const design = { ...blankBuilding("profile-fixture", "2026-01-01T00:00:00.000Z"), name: "Three-storey drafting fixture" };
  design.levels = Array.from({ length: 3 }, (_, index) => {
    let floor = blankLevel(id(), `Storey ${index + 1}`, index * 3150);
    for (let position = 0; position < 7; position++) {
      const x = position % 4 * 4200, y = position < 4 ? 0 : 4000;
      floor = addRoom(floor, rectangle({ x, y }, { x: x + 4200, y: y + 4000 }), `Room ${position + 1}`, "Bedroom", id);
    }
    for (const [index, wall] of floor.walls.slice(0, 10).entries()) {
      floor = addOpening(floor, wall.id, index % 3 === 0 ? "Single door" : "Window", 2000);
    }
    floor.furniture = Array.from({ length: 17 }, (_, position) => {
      const room = position % 7;
      return { id: id(), catalogueId: position % 2 ? "wardrobe" : "dining-chair", position: {
        x: room % 4 * 4200 + 920 + Math.floor(position / 7) * 1150, y: (room < 4 ? 0 : 4000) + 900 + (position % 2) * 1800,
      }, rotation: position % 2 ? 0 : 90, width: position % 2 ? 1000 : 480, depth: position % 2 ? 600 : 550, height: position % 2 ? 2000 : 920, material: "timber" };
    });
    return floor;
  });
  design.levels[0].stairs.push({ id: id(), destination: design.levels[1].id, width: 900, run: 3100, landing: 1100, rotation: 0, configuration: "Straight", position: { x: 640, y: 2000 } });
  design.levels[1].stairs.push({ id: id(), destination: design.levels[2].id, width: 900, run: 3100, landing: 1100, rotation: 0, configuration: "Straight", position: { x: 4840, y: 2000 } });
  design.roofs = [{ id: id(), level: design.levels[2].id, type: "Flat", overhang: 0, pitch: 0, material: "roof-tiles" }];
  return validateDocument(design);
}

function geometryBatch(design: BuildingDocument) {
  const stairs = buildingStairs(design);
  return design.levels.flatMap((level, index) => levelMesh(level, index === 0,
    stairs.filter(({ destination }) => destination === level.id).flatMap(({ layout }) => layout ?? []),
    stairs.filter(({ source }) => source === level.id).flatMap(({ layout }) => layout ?? [])))
    .concat(...design.roofs.map((roof) => roofMesh(design.levels.find(({ id }) => id === roof.level)!, roof).parts));
}

async function scripts(page: Page) {
  const paths = await page.evaluate(() => [...new Set(performance.getEntriesByType("resource").map(({ name }) => new URL(name).pathname)
    .filter((path) => path.includes("/_next/static/chunks/") && path.endsWith(".js")))]);
  return new Map(await Promise.all(paths.map(async (path) => [path, await readFile(join("out/_next/static/chunks", basename(path)))] as const)));
}
const size = (entries: Map<string, Buffer>, previous = new Map()) => [...entries].reduce((bytes, [path, body]) => bytes + (previous.has(path) ? 0 : body.length), 0);
const evidence = process.env.HOUSE_STUDIO_EVIDENCE_DIR;

async function browserClock(page: Page, trigger: Locator, mark: string, target: string, attribute?: string) {
  await trigger.evaluate((button, { mark, target, attribute }) => {
    button.addEventListener("click", () => {
      const prior = attribute ? document.querySelector(target)?.getAttribute(attribute) : undefined;
      const started = performance.now();
      const observer = new MutationObserver(() => {
        const result = document.querySelector(target);
        if (!result || (attribute && result.getAttribute(attribute) === prior)) return;
        observer.disconnect();
        performance.measure(mark, { start: started, end: performance.now() });
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: Boolean(attribute) });
    }, { once: true, capture: true });
  }, { mark, target, attribute });
  await trigger.click();
  await expect.poll(() => page.evaluate((mark) => performance.getEntriesByName(mark).length, mark)).toBe(1);
  return page.evaluate((mark) => performance.getEntriesByName(mark)[0].duration, mark);
}

test("wall splitting and merging preserve an attached opening and the room cycle", () => {
  const floor = addRoom(blankLevel(), rectangle({ x: 0, y: 0 }, { x: 6000, y: 4000 }), "Room", "Lounge");
  const wall = floor.walls[0];
  const withDoor = addOpening(floor, wall.id, "Single door", 3800);
  expect(() => splitWall(withDoor, wall, 3800)).toThrow(/split an opening/);
  const split = splitWall(withDoor, wall, 1900);
  expect(split.rooms[0].boundary).toHaveLength(5);
  const [first, second] = split.walls;
  expect(split.openings[0].wall).toBe(second.id);
  const merged = mergeWalls(split, first, second);
  expect(merged.openings).toEqual(withDoor.openings);
  expect(merged.rooms[0].boundary).toEqual(withDoor.rooms[0].boundary);
});

test("representative model exceeds the entity targets and produces deterministic real geometry", () => {
  const design = profileFixture();
  expect(design.levels).toHaveLength(3);
  for (const [field, minimum] of [["rooms", 20], ["walls", 60], ["openings", 30], ["furniture", 50]] as const) {
    expect(design.levels.reduce((count, floor) => count + floor[field].length, 0)).toBeGreaterThanOrEqual(minimum);
  }
  expect(buildingStairs(design).every(({ layout }) => layout)).toBe(true);
  const first = geometryBatch(design);
  expect(first.every(({ positions }) => positions.length % 9 === 0 && positions.every(Number.isFinite))).toBe(true);
  expect(first.reduce((count, part) => count + part.positions.length / 9, 0)).toBeGreaterThan(4000);
  expect(geometryBatch(design)).toEqual(first);
});

test("homepage remains free of the editor and direct Studio navigation and reload use the export prefix", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => { if (response.status() >= 400) errors.push(response.url()); });
  await page.goto("./");
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all(Array.from(document.images, (image) => { image.loading = "eager"; return image.decode(); })); });
  const home = await scripts(page);
  const modules = [...home.values()].map((body) => body.toString()).join("\n");
  expect(modules).not.toMatch(/Custom Design workspace|Custom 3D building model|First-person walkthrough|jsPDF|WebGLRenderer/);
  if (evidence) await page.screenshot({ path: join(evidence, "hs08-home.png"), fullPage: true });
  await page.goto("house-studio/");
  await expect(page.getByRole("button", { name: "Reset camera" })).toBeVisible();
  const url = page.url();
  await page.reload();
  await expect(page.getByRole("button", { name: "Reset camera" })).toBeVisible();
  expect(page.url()).toBe(url);
  if (evidence) await page.screenshot({ path: join(evidence, "hs08-quick.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("touch pinch and one-finger pan change the viewport, and keyboard focus leaves the plan", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 375, height: 900 }, isMobile: true, hasTouch: true });
  try {
    await page.goto("house-studio/");
    await page.getByRole("button", { name: "Custom Design", exact: true }).tap();
    const editor = page.getByRole("region", { name: "Custom Design workspace" });
    const plan = editor.getByRole("img", { name: "Interactive floor plan" });
    await plan.scrollIntoViewIfNeeded();
    const box = (await plan.boundingBox())!;
    const center = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
    const client = await page.context().newCDPSession(page);
    const initial = (await plan.getAttribute("viewBox"))!.split(" ").map(Number);
    const fingers = (offset: number) => [{ x: center.x - offset, y: center.y, id: 1 }, { x: center.x + offset, y: center.y, id: 2 }];
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(25) });
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(60) });
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const current = (await plan.getAttribute("viewBox"))!.split(" ").map(Number);
    expect(current[2]).toBeLessThan(initial[2]);
    await editor.getByRole("button", { name: "Pan", exact: true }).tap();
    await plan.scrollIntoViewIfNeeded();
    const y = Math.round((await plan.boundingBox())!.y + box.height / 2);
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: center.x, y, id: 1 }] });
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: center.x + 35, y: y + 10, id: 1 }] });
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const panned = (await plan.getAttribute("viewBox"))!.split(" ").map(Number);
    expect(panned[0]).toBeLessThan(current[0]);
    expect(panned[2]).toBe(current[2]);
    await plan.focus();
    await expect(plan).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(plan).not.toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    if (evidence) await editor.screenshot({ path: join(evidence, "hs08-mobile-touch.png") });
  } finally { await page.close(); }
});

test("profile local production editor load, geometry, editing, orbit, heap and script phases", async ({ page }, info) => {
  test.skip(process.env.HOUSE_STUDIO_PROFILE !== "1", "Run with HOUSE_STUDIO_PROFILE=1 on the review machine.");
  test.setTimeout(180_000);
  const hostLoadAtStart = loadavg();
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: /From the first line/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const home = await scripts(page);
  await page.goto("house-studio/");
  await expect(page.getByRole("button", { name: "Reset camera" })).toBeVisible();
  const guided = await scripts(page);
  const editor = page.getByRole("region", { name: "Custom Design workspace" });
  const editorLoad = await browserClock(page, page.getByRole("button", { name: "Custom Design", exact: true }), "editor-load", ".drafting-canvas");
  const drafting = await scripts(page);
  const design = profileFixture();
  await editor.locator('input[type="file"]').setInputFiles({ name: "profile.phelembe.json", mimeType: "application/json", buffer: Buffer.from(serializeDocument(design)) });
  await expect(editor.getByRole("heading", { name: design.name })).toBeVisible();
  const mesh = editor.getByLabel("3D mesh triangle count");
  await editor.getByRole("button", { name: "Split view" }).click();
  await expect(mesh).not.toHaveText("0 triangles");
  const showing3d = await scripts(page);
  const coldMeshMs = Number(await mesh.getAttribute("data-mesh-ms"));
  const triangles = Number((await mesh.textContent())!.split(" ")[0]);
  const canvas = editor.getByLabel("Custom 3D building model");
  await expect(canvas).toHaveAttribute("data-render-count", /^\d+$/);
  await editor.getByLabel("Floor", { exact: true }).selectOption({ label: "Storey 3" });
  await editor.getByLabel("Inspect object").selectOption({ label: "Room 4" });
  await editor.getByLabel("Width (mm)", { exact: true }).fill("4400");
  const editLatency = await browserClock(page, editor.getByRole("button", { name: "Apply room properties" }), "edit-mesh", "output[data-mesh-ms]", "data-width");
  const editMeshMs = Number(await mesh.getAttribute("data-mesh-ms"));
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * .45, box.y + box.height * .45);
  await canvas.evaluate((canvas) => canvas.addEventListener("pointerdown", (event) => {
    (canvas as HTMLCanvasElement).dataset.profilePointer = String((event as PointerEvent).pointerId);
  }, { once: true, capture: true }));
  await page.mouse.down();
  const orbit = await canvas.evaluate(async (canvas, box) => {
    const element = canvas as HTMLCanvasElement;
    const pointerId = Number(element.dataset.profilePointer);
    const started = performance.now();
    const first = Number(element.dataset.renderCount);
    let now = started;
    while (now - started < 2500) {
      now = await new Promise<number>(requestAnimationFrame);
      const angle = (now - started) * .009;
      element.dispatchEvent(new PointerEvent("pointermove", { pointerId, pointerType: "mouse", buttons: 1, bubbles: true,
        clientX: box.x + box.width * (.5 + Math.cos(angle) * .12), clientY: box.y + box.height * (.5 + Math.sin(angle) * .08) }));
    }
    return { orbitDurationMs: now - started, orbitFrames: Number(element.dataset.renderCount) - first };
  }, box);
  await page.mouse.up();

  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  async function heap() {
    await session.send("HeapProfiler.collectGarbage");
  return (await session.send("Performance.getMetrics")).metrics.find(({ name }) => name === "JSHeapUsedSize")!.value;
  }
  const beforeHeap = await heap();
  for (let cycle = 0; cycle < 5; cycle++) {
    await editor.getByRole("button", { name: "Plan", exact: true }).click();
    await expect(canvas).toHaveCount(0);
    await editor.getByRole("button", { name: "Split view" }).click();
    await expect(canvas).toBeVisible();
    await expect(mesh).not.toHaveText("0 triangles");
  }
  const afterHeap = await heap();
  if (evidence) await editor.screenshot({ path: join(evidence, "hs08-representative-split.png") });
  await editor.getByRole("button", { name: "Plans and design pack" }).click();
  const beforePdf = await scripts(page);
  const [file] = await Promise.all([page.waitForEvent("download"), editor.getByRole("button", { name: "Download design pack" }).click()]);
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe("%PDF-");
  const afterPdf = await scripts(page);

  geometryBatch(design);
  const pureSamples = Array.from({ length: 15 }, () => {
    const start = performance.now(); geometryBatch(design); return performance.now() - start;
  }).sort((a, b) => a - b);
  const measurements = {
    browser: page.context().browser()!.version(), hostLoadAtStart, triangles, editorLoad, coldMeshMs, editLatency, editMeshMs,
    pureMeshMedianMs: pureSamples[7], pureMeshP95Ms: pureSamples.at(-1), orbitFps: orbit.orbitFrames / (orbit.orbitDurationMs / 1000),
    ...orbit, heapUsedBeforeBytes: beforeHeap, heapUsedAfterBytes: afterHeap,
    pageScriptsBytes: { home: size(home), quickStudio: size(guided), extraDrafting: size(drafting, guided), extraCustomThree: size(showing3d, drafting), lazyPdf: size(afterPdf, beforePdf) },
  };
  console.log(JSON.stringify(measurements, null, 2));
  await info.attach("profile-measurements", { body: JSON.stringify(measurements, null, 2), contentType: "application/json" });
  expect(errors).toEqual([]);
  expect(editorLoad).toBeLessThan(550);
  expect(coldMeshMs).toBeLessThan(110);
  expect(editLatency).toBeLessThan(240);
  expect(measurements.orbitFps).toBeGreaterThan(18);
  expect(afterHeap - beforeHeap).toBeLessThan(10 * 1024 * 1024);
});
