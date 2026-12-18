import { limits, openingTypes, roomTypes, type BuildingDocument, type Level, type Opening, type Point } from "./document";
import { edgeKey, intersections, length, pointKey, roomPolygon, simplePolygon, vertexMap } from "./planar";
import { polygonsOverlap } from "./topology";

function fail(message: string): never { throw new Error(message); }

function record(value: unknown, required: string, optional = ""): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail("Expected an object in the project file.");
  const keys = required.split(" ");
  if (keys.some((key) => !Object.hasOwn(value, key)) || Object.keys(value).some((key) => !keys.includes(key) && key !== optional)) fail("Unsupported or missing project fields.");
  return value as Record<string, unknown>;
}

function list(value: unknown, limit: number) {
  if (!Array.isArray(value) || value.length > limit) fail(`Expected a list of at most ${limit} items.`);
  return value as unknown[];
}

function text(value: unknown, max: number, empty = false) {
  if (typeof value !== "string" || (!empty && !value.trim()) || value.length > max) fail(`Invalid project text (maximum ${max} characters).`);
  for (const character of value) {
    const code = character.codePointAt(0)!;
    if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || (code >= 0xd800 && code <= 0xdfff) || code === 0xfffe || code === 0xffff) {
      fail("Project text contains an unsupported control character.");
    }
  }
}

function id(value: unknown): asserts value is string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) fail("Invalid entity identifier.");
}

function choice(value: unknown, choices: readonly string[]) {
  if (typeof value !== "string" || !choices.includes(value)) fail(`Unsupported value. Expected ${choices.join(", ")}.`);
}

function integer(value: unknown, low: number, high: number) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < low || value > high) fail(`Expected an integer from ${low} to ${high}.`);
}

function point(value: Record<string, unknown>) {
  integer(value.x, -limits.coordinate, limits.coordinate);
  integer(value.y, -limits.coordinate, limits.coordinate);
}

function iso(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) fail("Invalid project date.");
}

function shape(value: unknown): asserts value is BuildingDocument {
  const document = record(value, "schemaVersion id name createdAt updatedAt units levels roofs materials settings notes");
  if (document.schemaVersion !== 1 || document.units !== "mm") fail("This project version is not supported.");
  id(document.id); text(document.name, 120); text(document.notes, 4000, true);
  iso(document.createdAt); iso(document.updatedAt);
  choice(record(document.settings, "lighting").lighting, ["Day", "Evening", "Night"]);
  for (const entry of list(document.materials, limits.materials)) {
    const item = record(entry, "id name color finish");
    id(item.id); text(item.name, 80); choice(item.finish, ["matte", "glass", "metal"]);
    if (typeof item.color !== "string" || !/^#[\da-f]{6}$/i.test(item.color)) fail("Material colour must be a six-digit hex colour.");
  }
  const levels = list(document.levels, limits.levels);
  if (!levels.length) fail("A design requires at least one floor.");
  for (const entry of levels) {
    const level = record(entry, "id name elevation slab ceiling vertices walls rooms openings furniture stairs");
    id(level.id); text(level.name, 80); integer(level.elevation, -15000, 60_000); integer(level.slab, 80, 1000); integer(level.ceiling, 1700, 8000);
    for (const item of list(level.vertices, limits.vertices)) {
      const vertex = record(item, "id x y"); id(vertex.id); point(vertex);
    }
    for (const item of list(level.walls, limits.walls)) {
      const wall = record(item, "id start end thickness height material type");
      id(wall.id); id(wall.start); id(wall.end); id(wall.material); integer(wall.thickness, 50, 1000); integer(wall.height, 200, 8000); choice(wall.type, ["interior", "exterior"]);
    }
    for (const item of list(level.rooms, limits.rooms)) {
      const room = record(item, "id name type boundary floorMaterial ceilingMaterial");
      id(room.id); text(room.name, 80); choice(room.type, roomTypes); id(room.floorMaterial); id(room.ceilingMaterial);
      list(room.boundary, limits.vertices).forEach(id);
    }
    for (const item of list(level.openings, limits.openings)) {
      const opening = record(item, "id wall type offset width height sill swing");
      id(opening.id); id(opening.wall); choice(opening.type, openingTypes); choice(opening.swing, ["left", "right", "none"]);
      integer(opening.offset, 0, 425_000); integer(opening.width, 100, 10_000); integer(opening.height, 100, 8000); integer(opening.sill, 0, 8000);
    }
    for (const item of list(level.furniture, limits.furniture)) {
      const object = record(item, "id catalogueId position rotation width depth height material");
      id(object.id); id(object.catalogueId); id(object.material); point(record(object.position, "x y")); integer(object.rotation, 0, 359);
      integer(object.width, 50, 8000); integer(object.depth, 50, 8000); integer(object.height, 50, 5000);
    }
    for (const item of list(level.stairs, limits.stairs)) {
      const stair = record(item, "id destination position rotation width run landing configuration");
      id(stair.id); id(stair.destination); point(record(stair.position, "x y")); integer(stair.rotation, 0, 359);
      integer(stair.width, 600, 4000); integer(stair.run, 1000, 15000); integer(stair.landing, 600, 4000); choice(stair.configuration, ["Straight", "L-shaped", "U-shaped"]);
    }
  }
  for (const item of list(document.roofs, limits.roofs)) {
    const roof = record(item, "id level type pitch overhang material", "room");
    id(roof.id); id(roof.level); id(roof.material); if ("room" in roof) id(roof.room);
    choice(roof.type, ["Flat", "Gable", "Hip", "Shed"]); integer(roof.pitch, 0, 65); integer(roof.overhang, 0, 1800);
  }
}

export function openingFits(level: Level, wallId: string, opening: Opening) {
  const wall = level.walls.find(({ id }) => id === wallId);
  if (!wall || opening.offset < 0 || opening.width < 100 || opening.height < 100 || opening.sill < 0) return false;
  const vertices = vertexMap(level);
  if (opening.offset + opening.width > length(vertices.get(wall.start)!, vertices.get(wall.end)!) + .001 || opening.sill + opening.height > wall.height) return false;
  return !level.openings.some((other) => other.id !== opening.id && other.wall === wallId &&
    other.offset < opening.offset + opening.width && opening.offset < other.offset + other.width &&
    other.sill < opening.sill + opening.height && opening.sill < other.sill + other.height);
}

function integrity(document: BuildingDocument) {
  const ids = new Set([document.id]);
  function unique(items: { id: string }[]) {
    for (const { id } of items) {
      if (ids.has(id)) fail(`Duplicate identifier: ${id}.`);
      ids.add(id);
    }
  }
  unique(document.levels); unique(document.roofs); unique(document.materials);
  const materials = new Set(document.materials.map(({ id }) => id));
  const elevations = new Set<number>();
  const levels = new Map(document.levels.map((level) => [level.id, level]));
  for (const level of document.levels) {
    if (elevations.has(level.elevation)) fail("Floors must have different elevations.");
    elevations.add(level.elevation);
    for (const items of [level.vertices, level.walls, level.rooms, level.openings, level.furniture, level.stairs]) unique(items);
    const vertices = vertexMap(level);
    if (new Set(level.vertices.map(pointKey)).size !== vertices.size) fail("Two vertices occupy the same location.");
    const edges = new Set<string>();
    for (const [index, wall] of level.walls.entries()) {
      const a = vertices.get(wall.start) ?? fail("A wall has a missing endpoint.");
      const b = vertices.get(wall.end) ?? fail("A wall has a missing endpoint.");
      const key = edgeKey(wall.start, wall.end);
      if (wall.start === wall.end || edges.has(key) || !materials.has(wall.material)) fail("Invalid or duplicate wall.");
      edges.add(key);
      for (let earlier = 0; earlier < index; earlier++) {
        const other = level.walls[earlier];
        const contacts = intersections(a, b, vertices.get(other.start)!, vertices.get(other.end)!);
        if (contacts.length > 1 || contacts.some(({ first, second }) => (first > 0 && first < 1) || (second > 0 && second < 1))) fail("Walls must be joined at intersections.");
      }
    }
    const polygons: Point[][] = [];
    for (const room of level.rooms) {
      const attached = room.boundary.every((start, index) => edges.has(edgeKey(start, room.boundary[(index + 1) % room.boundary.length])));
      if (!attached || !materials.has(room.floorMaterial) || !materials.has(room.ceilingMaterial)) fail(`Room “${room.name}” has an invalid wall boundary or finish.`);
      const polygon = roomPolygon(level, room.boundary);
      if (!simplePolygon(polygon) || polygons.some((other) => polygonsOverlap(other, polygon))) fail(`Room “${room.name}” has a crossing or overlapping outline.`);
      polygons.push(polygon);
    }
    for (const opening of level.openings) if (!openingFits(level, opening.wall, opening)) fail("An opening overlaps another or does not fit its wall.");
    for (const furniture of level.furniture) if (!materials.has(furniture.material)) fail("Missing furniture finish.");
    for (const stair of level.stairs) if ((levels.get(stair.destination)?.elevation ?? -Infinity) <= level.elevation) fail("Stairs must connect to a higher floor.");
  }
  for (const [index, roof] of document.roofs.entries()) {
    const level = levels.get(roof.level);
    if (!level || !materials.has(roof.material) || (roof.room && !level.rooms.some(({ id }) => id === roof.room))) fail("A roof references a missing floor, room or finish.");
    if (document.roofs.slice(0, index).some((other) => other.level === roof.level && (!other.room || !roof.room || other.room === roof.room))) fail("Roof sections must use distinct rooms or one whole-floor section.");
  }
}

/** The first on-disk format needs no historical transformations. Future formats migrate here. */
export function migrateDocument(value: unknown) {
  if (!value || typeof value !== "object" || !("schemaVersion" in value) || value.schemaVersion !== 1) fail("This project version is not supported.");
  return value;
}

export function validateDocument(value: unknown): BuildingDocument {
  const migrated = migrateDocument(value);
  shape(migrated);
  integrity(migrated);
  return migrated;
}

export function serializeDocument(document: BuildingDocument) {
  return JSON.stringify(document, (_, value: unknown) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  }, 2);
}

export function parseDocument(json: string) {
  if (json.length > limits.fileBytes || new TextEncoder().encode(json).byteLength > limits.fileBytes) fail("This project file is larger than 2 MB.");
  let value: unknown;
  try { value = JSON.parse(json); } catch { fail("This file is not valid JSON."); }
  return validateDocument(value);
}
