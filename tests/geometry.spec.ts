import { expect, test } from "@playwright/test";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { addOpening } from "../lib/studio/commands";
import { blankBuilding, blankLevel, type Furniture, type Point, type Roof, type Stair } from "../lib/studio/document";
import { levelMesh, roofMesh, triangulate } from "../lib/studio/mesh";
import { bounds, cross } from "../lib/studio/planar";
import { addRoom, insertWalls } from "../lib/studio/topology";
import { appendFloor, checkStair, removeFloor } from "../lib/studio/storeys";
import { validateDocument } from "../lib/studio/validation";
import { catalogue, furnitureSolids } from "../lib/studio/catalogue";
import { furnitureFootprint, furnitureWarnings } from "../lib/studio/furniture";

test("concave floor triangulation preserves area and winding across both input directions", () => {
  const outline = [{ x: 0, y: 0 }, { x: 5000, y: 0 }, { x: 5000, y: 2000 }, { x: 2000, y: 2000 }, { x: 2000, y: 5000 }, { x: 0, y: 5000 }];
  for (const polygon of [outline, [...outline].reverse()]) {
    const triangles = triangulate(polygon);
    const areas = triangles.map(([a, b, c]) => cross(polygon[a], polygon[b], polygon[c]) / 2);
    expect(areas.every((area) => area > 0)).toBe(true);
    expect(areas.reduce((sum, area) => sum + area, 0)).toBe(16_000_000);
    expect(triangles.flat().every((index) => index >= 0 && index < polygon.length)).toBe(true);
  }
  const level = addRoom(blankLevel(), outline, "Concave", "Lounge");
  const parts = levelMesh(level, true);
  expect(parts.map(({ part }) => part)).toEqual(expect.arrayContaining(["foundation", "slab", "floor", "ceiling", "walls"]));
  expect(levelMesh(level, true)).toEqual(parts);
  const slab = parts.find(({ part }) => part === "slab")!;
  const geometry = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(slab.positions, 3));
  geometry.computeVertexNormals(); geometry.computeBoundingBox();
  expect(geometry.boundingBox!.min.y).toBeCloseTo(-.28);
  expect(geometry.boundingBox!.max.y).toBe(0);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const mesh = new Mesh(geometry, material);
  const probe = (x: number, z: number) => new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0)).intersectObject(mesh).length;
  expect(probe(1.1, 4.1)).toBeGreaterThan(0);
  expect(probe(4.1, 4.1)).toBe(0);
  geometry.dispose(); material.dispose();
});

test("doorway and window are empty through the full structural wall thickness", () => {
  const start: Point = { x: 0, y: 0 };
  const end: Point = { x: 6000, y: 0 };
  let level = insertWalls(blankLevel(), [[start, end]]);
  level = addOpening(level, level.walls[0].id, "Single door", 1700);
  level = addOpening(level, level.walls[0].id, "Window", 4500);
  const part = levelMesh(level, false).find(({ material }) => material === "paint")!;
  const geometry = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(part.positions, 3));
  geometry.computeBoundingBox();
  expect(geometry.boundingBox!.max.x).toBe(6);
  expect(geometry.boundingBox!.max.y).toBeCloseTo(2.87);
  expect(geometry.boundingBox!.max.z - geometry.boundingBox!.min.z).toBeCloseTo(.12);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const mesh = new Mesh(geometry, material);
  const probe = (x: number, elevation: number) => new Raycaster(new Vector3(x, elevation, 1), new Vector3(0, 0, -1)).intersectObject(mesh).length;
  expect(probe(1.7, 1)).toBe(0);
  expect(probe(1.7, 2.15)).toBeGreaterThan(0);
  expect(probe(4.5, 1.25)).toBe(0);
  expect(probe(4.5, .8)).toBeGreaterThan(0);
  expect(probe(3.1, 1)).toBeGreaterThan(0);
  geometry.dispose(); material.dispose();
});

test("T and cross junctions produce repeatable finite buffers across diverse angles", () => {
  for (let turn = 1; turn <= 19; turn++) {
    const level = insertWalls(blankLevel(), [
      [{ x: -3500, y: 0 }, { x: 3500, y: 0 }],
      [{ x: -175 * turn, y: -1000 }, { x: 175 * turn, y: 1000 }],
      [{ x: 0, y: 0 }, { x: 2800, y: 450 }],
    ]);
    const parts = levelMesh(level, false);
    expect(parts[0].positions.length).toBeGreaterThan(0);
    expect(parts.every(({ positions }) => positions.length % 9 === 0 && positions.every(Number.isFinite))).toBe(true);
    expect(levelMesh(level, false)).toEqual(parts);
  }
});

test("storey duplication remaps topology; each supported stair reaches the upper floor and cuts through its slab", () => {
  let building = blankBuilding();
  const source = addRoom(building.levels[0], [{ x: 0, y: 0 }, { x: 9000, y: 0 }, { x: 9000, y: 8000 }, { x: 0, y: 8000 }], "Hall", "Entrance hall");
  building = appendFloor({ ...building, levels: [source] }, source);
  const upper = building.levels[1];
  expect(upper.elevation).toBe(3150);
  expect(upper.vertices.map(({ id }) => id).every((id) => !source.vertices.some((vertex) => vertex.id === id))).toBe(true);
  for (const configuration of ["Straight", "L-shaped", "U-shaped"] as const) {
    const stair: Stair = { id: "stair", destination: upper.id, width: 1000, run: 4200, landing: 1200, position: { x: 1000, y: 1500 }, rotation: 0, configuration };
    const { layout, issue } = checkStair(source, upper, stair);
    expect(issue).toBeUndefined();
    expect(layout?.steps.at(-1)?.top).toBe(upper.elevation - source.elevation);
    const slab = levelMesh(upper, false, [layout!]).find(({ part }) => part === "slab")!;
    const geometry = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(slab.positions, 3));
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const mesh = new Mesh(geometry, material);
    const probe = (x: number, z: number) => new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0)).intersectObject(mesh).length;
    expect(probe(1.45, 1.48)).toBe(0);
    expect(probe(7.2, 6.5)).toBeGreaterThan(0);
    expect(levelMesh(source, true, [], [layout!]).some(({ part }) => part === "stair")).toBe(true);
    const connected = validateDocument({ ...building, levels: [{ ...source, stairs: [stair] }, upper] });
    expect(removeFloor(connected, upper.id).levels[0].stairs).toHaveLength(0);
    expect(checkStair(source, upper, { ...stair, position: { x: 8600, y: 1500 } }).issue).toBeTruthy();
    geometry.dispose(); material.dispose();
  }
});

test("rectangular roof forms respect pitch, overhang and materials", () => {
  const level = addRoom(blankLevel(), [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 4000 }, { x: 0, y: 4000 }], "Hall", "Entrance hall");
  for (const type of ["Flat", "Gable", "Hip", "Shed"] as const) {
    const roof: Roof = { id: "roof", level: level.id, type, pitch: 45, overhang: 300, material: "metal" };
    const { parts, note } = roofMesh(level, roof);
    expect(note).toBeUndefined();
    const layer = parts.find(({ part }) => part === "roof covering")!;
    expect(layer.material).toBe("metal");
    const geometry = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(layer.positions, 3));
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.x).toBeCloseTo(-.3);
    expect(geometry.boundingBox!.max.x).toBeCloseTo(6.3);
    expect(geometry.boundingBox!.max.y).toBeCloseTo(type === "Flat" ? 3.05 : type === "Shed" ? 7.65 : 5.35);
    geometry.dispose();
  }
});

test("every furniture catalogue entry produces finite local geometry inside its rotated footprint", () => {
  const objects = catalogue.flatMap(({ objects }) => objects);
  expect(objects).toHaveLength(34);
  for (const { id, width, depth, height } of objects) {
    const item: Furniture = { id, catalogueId: id, position: { x: 2500, y: 4000 }, width, depth, height, rotation: 90, material: "timber" };
    const outline = bounds(furnitureFootprint(item));
    expect(outline.width).toBeCloseTo(depth);
    expect(outline.height).toBeCloseTo(width);
    const solids = furnitureSolids(item);
    expect(solids.length).toBeGreaterThanOrEqual(2);
    expect(solids.every(({ top, base }) => Number.isFinite(top) && Number.isFinite(base) && top > base)).toBe(true);
    for (const point of solids.flatMap(({ polygon }) => polygon)) {
      expect(point.x).toBeGreaterThanOrEqual(outline.x - .001);
      expect(point.x).toBeLessThanOrEqual(outline.x + outline.width + .001);
      expect(point.y).toBeGreaterThanOrEqual(outline.y - .001);
      expect(point.y).toBeLessThanOrEqual(outline.y + outline.height + .001);
    }
  }
});

test("furniture collision warnings preserve objects and identify wall, bounds and another prop", () => {
  const level = addRoom(blankLevel(), [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 4000 }, { x: 0, y: 4000 }], "Room", "Lounge");
  const chair: Furniture = { id: "a", catalogueId: "dining-chair", position: { x: 150, y: 2300 }, width: 480, depth: 550, height: 920, rotation: 15, material: "timber" };
  const furnished = { ...level, furniture: [chair, { ...chair, id: "b", position: { x: 500, y: 2300 } }] };
  expect(furnitureWarnings(furnished)).toEqual([
    { id: "a", messages: ["Overlaps a wall or its opening clearance", "Outside one enclosed room", "Overlaps another furniture object"] },
    { id: "b", messages: ["Overlaps another furniture object"] },
  ]);
  expect(levelMesh(furnished, false).some(({ part }) => part === "furniture")).toBe(true);
});
