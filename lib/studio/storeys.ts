import { blankLevel, makeId, type BuildingDocument, type Level, type Point, type Stair } from "./document";
import { contains, interpolate, intersections, length, roomPolygon, vertexMap } from "./planar";
import { enclosedFaces } from "./topology";

export function appendFloor(document: BuildingDocument, duplicate?: Level) {
  const highest = document.levels.reduce((a, b) => a.elevation > b.elevation ? a : b);
  const elevation = highest.elevation + Math.max(highest.ceiling, ...highest.walls.map(({ height }) => height)) + (duplicate?.slab ?? 280);
  const floor = blankLevel(makeId(), duplicate ? `${duplicate.name.slice(0, 74)} copy` : `Floor ${document.levels.length + 1}`, elevation);
  if (duplicate) {
    const ids = new Map([...duplicate.vertices, ...duplicate.walls, ...duplicate.rooms, ...duplicate.openings, ...duplicate.furniture].map(({ id }) => [id, makeId()]));
    const newId = (id: string) => ids.get(id)!;
    floor.slab = duplicate.slab;
    floor.ceiling = duplicate.ceiling;
    floor.vertices = duplicate.vertices.map((v) => ({ ...v, id: newId(v.id) }));
    floor.walls = duplicate.walls.map((w) => ({ ...w, id: newId(w.id), start: newId(w.start), end: newId(w.end) }));
    floor.rooms = duplicate.rooms.map((r) => ({ ...r, id: newId(r.id), boundary: r.boundary.map(newId) }));
    floor.openings = duplicate.openings.map((o) => ({ ...o, id: newId(o.id), wall: newId(o.wall) }));
    floor.furniture = duplicate.furniture.map((f) => ({ ...f, id: newId(f.id) }));
  }
  return { ...document, levels: [...document.levels, floor] };
}

export function removeFloor(document: BuildingDocument, id: string) {
  if (document.levels.length < 2) throw new Error("A design must have at least one floor.");
  return { ...document, roofs: document.roofs.filter((roof) => roof.level !== id), levels: document.levels.filter((level) => level.id !== id).map((level) =>
    level.stairs.some((stair) => stair.destination === id) ? { ...level, stairs: level.stairs.filter((stair) => stair.destination !== id) } : level) };
}

type Step = { polygon: Point[]; top: number; base: number };
export type StairLayout = {
  footprints: Point[][]; steps: Step[]; entry: Point; exit: Point; rise: number;
  path: { start: Point; end: Point; base: number; top: number; width: number }[];
};

/** Position is the centre of the first nosing; rotation is clockwise from plan +X. */
export function stairLayout(stair: Stair, rise: number): StairLayout {
  const { width, run, landing, rotation, position, configuration } = stair;
  const angle = rotation * Math.PI / 180;
  const cs = Math.cos(angle), sn = Math.sin(angle);
  const world = ({ x, y }: Point) => ({ x: position.x + x * cs - y * sn, y: position.y + x * sn + y * cs });
  const half = width / 2;
  const footprints: Point[][] = [];
  const steps: Step[] = [];
  const path: StairLayout["path"] = [];
  function sector(start: Point, end: Point, base: number, top: number, span = width, isLanding = false) {
    const distance = length(start, end);
    const normal = { x: -(end.y - start.y) / distance, y: (end.x - start.x) / distance };
    const quad = (a: Point, b: Point) => [
      { x: a.x + normal.x * span / 2, y: a.y + normal.y * span / 2 }, { x: a.x - normal.x * span / 2, y: a.y - normal.y * span / 2 },
      { x: b.x - normal.x * span / 2, y: b.y - normal.y * span / 2 }, { x: b.x + normal.x * span / 2, y: b.y + normal.y * span / 2 },
    ].map(world);
    footprints.push(quad(start, end));
    const count = isLanding ? 1 : Math.max(1, Math.ceil((top - base) / 175));
    for (let index = 0; index < count; index++) steps.push({ polygon: quad(interpolate(start, end, index / count), interpolate(start, end, (index + 1) / count)),
      base: Math.max(0, isLanding ? top - 140 : base + (top - base) * (index - 1) / count), top: base + (top - base) * (index + 1) / count });
    if (!isLanding) path.push({ start: world(start), end: world(end), base, top, width: span });
  }
  const origin = { x: 0, y: 0 };
  let exit = { x: run + 280, y: 0 };
  if (configuration === "Straight") sector(origin, { x: run, y: 0 }, 0, rise);
  else {
    const leg = run / 2;
    sector(origin, { x: leg, y: 0 }, 0, rise / 2);
    if (configuration === "L-shaped") {
      const side = Math.max(landing, width);
      sector({ x: leg, y: side / 2 - half }, { x: leg + side, y: side / 2 - half }, rise / 2, rise / 2, side, true);
      const toe = { x: leg + side - half, y: side - half };
      sector(toe, { x: toe.x, y: toe.y + leg }, rise / 2, rise);
      exit = { x: toe.x, y: toe.y + leg + 280 };
    } else {
      sector({ x: leg, y: half }, { x: leg + landing, y: half }, rise / 2, rise / 2, 2 * width, true);
      sector({ x: leg, y: width }, { x: 0, y: width }, rise / 2, rise);
      exit = { x: -280, y: width };
    }
  }
  return { footprints, steps, path, rise, entry: world({ x: -280, y: 0 }), exit: world(exit) };
}

export function checkStair(source: Level, destination: Level, stair: Stair) {
  const rise = destination.elevation - source.elevation;
  if (rise < 350 || rise > 7500) return { issue: "Stair rise must be between 350 and 7,500 mm." };
  if (stair.configuration !== "Straight" && stair.landing < stair.width) return { issue: "The landing must be at least as wide as the stair." };
  if (stair.run / Math.ceil(rise / 175) < 130) return { issue: "The stair needs a longer run for this rise." };
  const layout = stairLayout(stair, rise);
  for (const [floor, access] of [[source, layout.entry], [destination, layout.exit]] as const) {
    const faces = enclosedFaces(floor).map((face) => roomPolygon(floor, face));
    const vertices = vertexMap(floor);
    if (!containsInAnyFace(faces, access) || layout.footprints.some((polygon) => polygon.some((point, index) => {
      const next = polygon[(index + 1) % polygon.length];
      return !containsInAnyFace(faces, point) || !containsInAnyFace(faces, interpolate(point, next, .5)) || floor.walls.some((wall) => {
        const a = vertices.get(wall.start)!, b = vertices.get(wall.end)!;
        return intersections(point, next, a, b).length > 0 || (index === 0 && contains(polygon, a));
      });
    }))) return { issue: `The stair and its access point must fit inside ${floor.name} without crossing walls.` };
  }
  return { layout };
}

function containsInAnyFace(faces: Point[][], point: Point) { return faces.some((face) => contains(face, point, false)); }

export function buildingStairs(document: Pick<BuildingDocument, "levels">) {
  const levels = new Map(document.levels.map((level) => [level.id, level]));
  return document.levels.flatMap((source) => source.stairs.map((stair) => {
    const destination = levels.get(stair.destination);
    return { source: source.id, destination: stair.destination, stair, ...(destination ? checkStair(source, destination, stair) : { issue: "Stair destination is missing." }) };
  }));
}

export type StairConnection = ReturnType<typeof buildingStairs>[number];
