import { expect, test } from "@playwright/test";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { addOpening } from "../lib/studio/commands";
import { blankBuilding, blankLevel, type Point, type Roof, type Stair } from "../lib/studio/document";
import { levelMesh, roofMesh, triangulate } from "../lib/studio/mesh";
import { cross } from "../lib/studio/planar";
import { addRoom, insertWalls } from "../lib/studio/topology";
import { appendFloor, checkStair, removeFloor } from "../lib/studio/storeys";
import { validateDocument } from "../lib/studio/validation";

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
