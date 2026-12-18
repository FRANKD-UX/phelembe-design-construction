import { expect, test } from "@playwright/test";
import { Mesh } from "three";
import { createHouse, disposeHouse } from "../lib/house-geometry";
import { initialConfig } from "../lib/house";
import { blankBuilding, editLevel, metres, mm } from "../lib/studio/document";
import { commit, redo, startHistory, undo } from "../lib/studio/history";
import { intersections, roomSchedule, signedArea, vertexMap } from "../lib/studio/planar";
import { quickDocument } from "../lib/studio/presets";
import { addRoom, discoverRooms, insertWalls } from "../lib/studio/topology";
import { parseDocument, serializeDocument, validateDocument } from "../lib/studio/validation";
import { wallPanels } from "../lib/studio/walls";

const p = (x: number, y: number) => ({ x, y });
const rect = (x: number, y: number, end: number, bottom: number) => [p(x,y), p(end,y), p(end,bottom), p(x,bottom)];

test("integer conversion, winding, and free-angle intersection are deterministic", () => {
  expect(mm(1.2345)).toBe(1235);
  expect(metres(1235)).toBe(1.235);
  expect(signedArea(rect(0, 0, 4000, 3000))).toBe(12_000_000);
  expect(signedArea(rect(0, 0, 4000, 3000).reverse())).toBe(-12_000_000);
  expect(intersections(p(0,0), p(3000,3000), p(1000,2000), p(2000,1000))).toEqual([{ point: p(1500,1500), first: .5, second: .5 }]);
});

test("room transactions split and reuse walls, preserve room IDs and reject invalid edits atomically", () => {
  const start = blankBuilding();
  const floor = start.levels[0].id;
  const a = commit(startHistory(start), (document) => editLevel(document, floor, (level) => addRoom(level, rect(0,0,4000,4000), "Lounge", "Lounge")));
  const b = commit(a, (document) => editLevel(document, floor, (level) => addRoom(level, rect(4000,1000,7500,4000), "Kitchen", "Kitchen")));
  const level = b.present.levels[0];
  const vertices = vertexMap(level);
  expect(level.walls.filter(({ start, end }) => [start, end].every((id) => vertices.get(id)?.x === 4000))).toHaveLength(2);
  expect(level.rooms[0].id).toBe(a.present.levels[0].rooms[0].id);
  expect(roomSchedule(level).map(({ area }) => area)).toEqual([16, 10.5]);
  expect(() => commit(b, (document) => editLevel(document, floor, (level) => addRoom(level, rect(3000,0,7000,3000), "Overlap", "Bedroom")))).toThrow(/overlap/);
  expect(() => addRoom(level, [p(0,0), p(5000,5000), p(5000,0), p(0,5000)], "Crossed", "Custom room")).toThrow(/crossing/);
  expect(undo(b).present).toBe(a.present);
  expect(redo(undo(b)).present).toBe(b.present);
});

test("wall graph discovers a concave room and normalizes crosses and collinear overlaps", () => {
  const level = blankBuilding().levels[0];
  const outline = [p(0,0),p(5000,0),p(5000,2000),p(2000,2000),p(2000,5000),p(0,5000)];
  const shell = insertWalls(level, outline.map((point, index) => [point, outline[(index + 1) % outline.length]]));
  expect(roomSchedule(discoverRooms(shell)).map(({ area }) => area)).toEqual([16]);
  const cross = insertWalls(level, [[p(0,0),p(2000,0)], [p(1000,-1000),p(1000,1000)], [p(1500,0),p(3000,0)]]);
  expect(cross.walls).toHaveLength(6);
  expect(cross.vertices.filter(({ x, y }) => x === 1000 && y === 0)).toHaveLength(1);
  validateDocument({ ...blankBuilding(), levels: [cross] });
});

test("each preset preserves room allocation, options and stable portable data", () => {
  for (const bedrooms of [2,3,4,5] as const) for (const storeys of [1,2] as const) {
    for (const roof of ["Flat", "Pitched"] as const) {
      const config = { ...initialConfig, bedrooms, storeys, roof, finish: "Timber" as const, lighting: "Night" as const };
      const document = quickDocument(config);
      expect(document.levels).toHaveLength(storeys);
      expect(document.levels.flatMap(({ rooms }) => rooms).filter(({ type }) => type === "Bedroom")).toHaveLength(bedrooms);
      expect(document.levels[0].walls.some(({ material }) => material === "timber")).toBe(true);
      expect(document.roofs[0].type).toBe(roof === "Flat" ? "Flat" : "Gable");
      expect(document.settings.lighting).toBe("Night");
      const json = serializeDocument(document);
      expect(serializeDocument(quickDocument(config))).toBe(json);
      expect(parseDocument(json)).toEqual(document);
    }
  }
  expect(() => parseDocument('{"schemaVersion":50}')).toThrow(/version/);
  expect(() => parseDocument('{"schemaVersion":1,"__proto__":{}}')).toThrow(/fields/);
  expect(() => parseDocument(serializeDocument({ ...blankBuilding(), name: "Invalid\u0001text" }))).toThrow(/control character/);
});

test("guided normal and exploded models use the canonical wall and aperture dimensions", () => {
  const document = quickDocument(initialConfig);
  const level = document.levels[0];
  const opening = level.openings.find(({ type }) => type === "Wide window")!;
  const wall = level.walls.find(({ id }) => id === opening.wall)!;
  const normal = createHouse(document, false);
  const exploded = createHouse(document, true);
  for (const group of [normal, exploded]) {
    const wallGroup = group.getObjectByName(wall.id)!;
    const slab = wallGroup.children[1] as Mesh;
    slab.geometry.computeBoundingBox();
    expect(slab.geometry.boundingBox!.max.x - slab.geometry.boundingBox!.min.x).toBeCloseTo(metres(opening.width), 5);
    const vertices = vertexMap(level);
    const start = vertices.get(wall.start)!;
    const end = vertices.get(wall.end)!;
    const panels = wallPanels(Math.hypot(start.x - end.x, start.y - end.y), wall.height, [opening]);
    expect(panels.some(({ start, end, base, top }) => opening.offset + opening.width / 2 > start && opening.offset + opening.width / 2 < end && base < opening.sill + 1 && top > opening.sill + 1)).toBe(false);
    disposeHouse(group);
  }
  const corrupted = structuredClone(document);
  corrupted.levels[0].openings[0].width = 9000;
  expect(() => validateDocument(corrupted)).toThrow(/opening/i);
});
