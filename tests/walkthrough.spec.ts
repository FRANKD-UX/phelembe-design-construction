import { expect, test } from "@playwright/test";
import { addOpening, rectangle } from "../lib/studio/commands";
import { blankBuilding, type Stair } from "../lib/studio/document";
import { appendFloor, buildingStairs } from "../lib/studio/storeys";
import { addRoom } from "../lib/studio/topology";
import { createWalkthrough } from "../lib/studio/walkthrough";

test("walkthrough navigation sweeps collisions and crosses a clear door but not a window or exterior wall", () => {
  const building = blankBuilding();
  let floor = addRoom(building.levels[0], rectangle({ x: 0, y: 0 }, { x: 4000, y: 3500 }), "Hall", "Passage");
  floor = addRoom(floor, rectangle({ x: 4000, y: 0 }, { x: 8000, y: 3500 }), "Room", "Lounge");
  const solid = createWalkthrough({ levels: [floor] }, []);
  const spawn = solid.spawn(floor.id, 1600)!;
  expect(spawn).toEqual({ x: 2000, y: 1750, elevation: 0 });
  expect(solid.move(spawn, 6500, 0, 1600).x).toBeLessThan(4000);
  const window = addOpening(floor, floor.walls[1].id, "Window", 1750);
  expect(createWalkthrough({ levels: [window] }, []).move(spawn, 6500, 0, 1600).x).toBeLessThan(4000);
  const door = addOpening(floor, floor.walls[1].id, "Single door", 1750);
  const reached = createWalkthrough({ levels: [door] }, []).move(spawn, 6500, 0, 1600);
  expect(reached.x).toBeGreaterThan(7600);
  expect(reached.x).toBeLessThan(8000);
  expect(reached.elevation).toBe(0);
  expect(createWalkthrough(building, []).spawn(building.levels[0].id, 1600)).toBeNull();
});

test("walker rises on supported steps, reaches the upper slab and never drops through its open stairwell", () => {
  const building = blankBuilding();
  const source = addRoom(building.levels[0], rectangle({ x: 0, y: 0 }, { x: 9000, y: 8000 }), "Stair hall", "Entrance hall");
  const levels = appendFloor({ ...building, levels: [source] }, source).levels;
  const upper = levels[1];
  const stair: Stair = { id: "stair", configuration: "Straight", position: { x: 1000, y: 2200 }, destination: upper.id, width: 1000, run: 4200, landing: 1000, rotation: 0 };
  levels[0] = { ...source, stairs: [stair] };
  const navigation = createWalkthrough({ levels }, buildingStairs({ levels }));
  const upperPose = navigation.move({ x: 720, y: 2200, elevation: 0 }, 4800, 0, 1600);
  expect(upperPose.elevation).toBe(3150);
  expect(upperPose.x).toBeGreaterThan(5300);
  const nearHole = navigation.move({ x: 2300, y: 1300, elevation: 3150 }, 0, 1200, 1600);
  expect(nearHole.y).toBeLessThanOrEqual(1700);
  expect(nearHole.elevation).toBe(3150);
});

test("browser walkthrough crosses a door, stops at a wall, and restores keyboard focus on exit", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("house-studio/");
  await page.getByRole("button", { name: "Custom Design", exact: true }).click();
  const workspace = page.getByRole("region", { name: "Custom Design workspace" });
  await workspace.getByRole("button", { name: "Draw room", exact: true }).click();
  await workspace.getByRole("button", { name: "Create room by coordinates" }).click();
  await workspace.getByLabel("Start X (mm)").fill("4000");
  await workspace.getByRole("button", { name: "Create room by coordinates" }).click();
  await workspace.getByRole("button", { name: "Add door", exact: true }).click();
  await workspace.getByLabel("Attach to wall").selectOption({ label: "Wall 2" });
  await workspace.getByLabel("Centre from wall start (mm)").fill("1750");
  await workspace.getByRole("button", { name: "Place opening by offset" }).click();
  await workspace.getByRole("button", { name: "3D preview", exact: true }).click();
  await workspace.getByRole("button", { name: "Enter walkthrough" }).click();
  const model = workspace.getByLabel("First-person walkthrough");
  await expect(model).toHaveAttribute("data-walk-x", "2000");
  for (let step = 0; step < 12; step++) await model.press("w");
  expect(Number(await model.getAttribute("data-walk-x"))).toBeGreaterThan(4000);
  for (let step = 0; step < 20; step++) await model.press("ArrowUp");
  const final = Number(await model.getAttribute("data-walk-x"));
  expect(final).toBeGreaterThan(7600);
  expect(final).toBeLessThan(8000);
  await model.press("Escape");
  await expect(workspace.getByLabel("Custom 3D building model")).toBeVisible();
  await expect(workspace.getByRole("button", { name: "Enter walkthrough" })).toBeFocused();
});

test("a blank plan explains missing interior and safely retains orbit view", async ({ page }) => {
  await page.goto("house-studio/");
  await page.getByRole("button", { name: "Custom Design", exact: true }).click();
  const workspace = page.getByRole("region", { name: "Custom Design workspace" });
  await workspace.getByRole("button", { name: "3D preview", exact: true }).click();
  await workspace.getByRole("button", { name: "Enter walkthrough" }).click();
  await expect(workspace.getByText("No accessible interior", { exact: false })).toBeVisible();
  await expect(workspace.getByLabel("Custom 3D building model")).toBeVisible();
});
