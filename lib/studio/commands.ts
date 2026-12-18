import { makeId, type Level, type Opening, type OpeningType, type Point, type Room, type Vertex, type Wall } from "./document";
import { bounds, cross, edgeKey, interpolate, length, projection, roomPolygon, rounded, signedArea, vertexMap } from "./planar";
import { addRoom, discoverRooms, enclosedFaces, insertWalls } from "./topology";
import { openingFits } from "./validation";

export type Selection = { kind: "room" | "wall" | "opening" | "vertex" | "furniture"; id: string };

export function rectangle(a: Point, b: Point) {
  return [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
}

export function setVertices(level: Level, positions: Map<string, Point>): Level {
  return { ...level, vertices: level.vertices.map((vertex) => {
    const position = positions.get(vertex.id);
    return position ? { ...rounded(position), id: vertex.id } : vertex;
  }) };
}

export function resizeRoom(level: Level, room: Room, x: number, y: number, width: number, depth: number) {
  if (width < 100 || depth < 100) throw new Error("Room dimensions must be at least 100 mm.");
  const polygon = roomPolygon(level, room.boundary);
  const box = bounds(polygon);
  return setVertices(level, new Map(polygon.map((point) => [point.id, {
    x: x + (point.x - box.x) * width / box.width,
    y: y + (point.y - box.y) * depth / box.height,
  }])));
}

export function cloneRoom(level: Level, room: Room) {
  const box = bounds(level.vertices);
  const polygon = roomPolygon(level, room.boundary);
  const delta = box.x + box.width + 1000 - bounds(polygon).x;
  const added = addRoom(level, polygon.map(({ x, y }) => ({ x: x + delta, y })), `${room.name.slice(0, 74)} copy`, room.type);
  const copy = added.rooms.at(-1)!;
  return { ...added, rooms: [...added.rooms.slice(0, -1), { ...copy, floorMaterial: room.floorMaterial, ceilingMaterial: room.ceilingMaterial }] };
}

export function drawWall(level: Level, a: Point, b: Point, type: Wall["type"]) {
  return discoverRooms(insertWalls(level, [[a, b]], makeId, type === "exterior" ? { type, thickness: 220, material: "plaster" } : {}));
}

export function splitWall(level: Level, wall: Wall, offset: number) {
  const vertices = vertexMap(level);
  const a = vertices.get(wall.start)!;
  const b = vertices.get(wall.end)!;
  const run = length(a, b);
  if (offset < 1 || offset >= run - 1) throw new Error("The split must land inside the wall.");
  return insertWalls(level, [[a, rounded(interpolate(a, b, offset / run))]]);
}

export function mergeWalls(level: Level, first: Wall, second: Wall) {
  const joint = [first.start, first.end].find((id) => id === second.start || id === second.end);
  const touching = level.walls.filter((wall) => wall.start === joint || wall.end === joint);
  if (!joint || first.id === second.id || touching.length !== 2) throw new Error("Choose two walls that meet at an unbranched endpoint.");
  if (first.type !== second.type || first.material !== second.material || first.height !== second.height || first.thickness !== second.thickness) throw new Error("Wall thickness, height, finish and type must match.");
  const vertices = vertexMap(level);
  const a = vertices.get(first.start === joint ? first.end : first.start)!;
  const b = vertices.get(second.start === joint ? second.end : second.start)!;
  const middle = vertices.get(joint)!;
  if (cross(a, middle, b) !== 0) throw new Error("Only straight, collinear walls can be merged.");
  const firstRun = length(a, middle);
  const secondRun = length(middle, b);
  return { ...level, vertices: level.vertices.filter(({ id }) => id !== joint), walls: level.walls.filter(({ id }) => id !== second.id).map((wall) =>
    wall.id === first.id ? { ...wall, start: a.id, end: b.id } : wall), rooms: level.rooms.map((room) => ({ ...room, boundary: room.boundary.filter((id) => id !== joint) })),
  openings: level.openings.map((opening) => {
    const onFirst = opening.wall === first.id;
    if (!onFirst && opening.wall !== second.id) return opening;
    const reverse = onFirst ? first.start !== a.id : second.end !== b.id;
    const run = onFirst ? firstRun : secondRun;
    const offset = Math.round((onFirst ? 0 : firstRun) + (reverse ? run - opening.offset - opening.width : opening.offset));
    const swing = reverse && opening.swing !== "none" ? (opening.swing === "left" ? "right" : "left") : opening.swing;
    return { ...opening, wall: first.id, offset, swing };
  }) } satisfies Level;
}

export function deleteSelection(level: Level, selection: Selection): Level {
  if (selection.kind === "furniture") return { ...level, furniture: level.furniture.filter(({ id }) => id !== selection.id) };
  if (selection.kind === "opening") return { ...level, openings: level.openings.filter(({ id }) => id !== selection.id) };
  if (selection.kind === "room") return { ...level, rooms: level.rooms.filter(({ id }) => id !== selection.id) };
  const removed = new Set(level.walls.filter((wall) => selection.kind === "wall" ? wall.id === selection.id :
    wall.start === selection.id || wall.end === selection.id).map(({ id }) => id));
  const walls = level.walls.filter(({ id }) => !removed.has(id));
  const used = new Set(walls.flatMap(({ start, end }) => [start, end]));
  const edges = new Set(walls.map(({ start, end }) => edgeKey(start, end)));
  return { ...level, walls, vertices: level.vertices.filter(({ id }) => used.has(id)), openings: level.openings.filter(({ wall }) => !removed.has(wall)),
    rooms: level.rooms.filter(({ boundary }) => boundary.every((id, index) => edges.has(edgeKey(id, boundary[(index + 1) % boundary.length])))),
  };
}

const apertureSizes: Record<OpeningType, [number, number, number, Opening["swing"]]> = {
  "Single door": [900, 2100, 0, "left"], "Double door": [1600, 2100, 0, "left"], "Sliding door": [1800, 2100, 0, "none"],
  "Garage door": [2450, 2200, 0, "none"], Window: [1050, 1050, 900, "none"], "Wide window": [1850, 1200, 850, "none"],
  "Full-height glazing": [1500, 2400, 0, "none"],
};

export function addOpening(level: Level, wallId: string, type: OpeningType, center: number) {
  const [width, height, sill, swing] = apertureSizes[type];
  const opening: Opening = { id: makeId(), wall: wallId, type, offset: Math.round(center - width / 2), width, height, sill, swing };
  if (!openingFits(level, wallId, opening)) throw new Error("This opening doesn't fit here. Choose a longer or clearer section of wall.");
  return { ...level, openings: [...level.openings, opening] };
}

export function snapPoint(level: Level, position: Point, grid: number, tolerance: number, geometry: boolean) {
  if (geometry) {
    const candidate = level.vertices.reduce<{ vertex?: Vertex; distance: number }>((best, vertex) => {
      const distance = length(vertex, position);
      return distance < best.distance ? { vertex, distance } : best;
    }, { distance: tolerance });
    if (candidate.vertex) return { x: candidate.vertex.x, y: candidate.vertex.y };
    const vertices = vertexMap(level);
    let closest: Point | undefined;
    let nearest = tolerance;
    for (const wall of level.walls) {
      const a = vertices.get(wall.start)!;
      const b = vertices.get(wall.end)!;
      const t = projection(a, b, position);
      if (t < 0 || t > 1) continue;
      const point = interpolate(a, b, t);
      const distance = length(point, position);
      if (distance < nearest) { nearest = distance; closest = point; }
    }
    if (closest) return rounded(closest);
  }
  return grid ? { x: Math.round(position.x / grid) * grid, y: Math.round(position.y / grid) * grid } : rounded(position);
}

export function levelDiagnostics(level: Level) {
  const faces = enclosedFaces(level);
  const polygons = faces.map((face) => roomPolygon(level, face));
  const boundaryEdges = new Set(faces.flatMap((face) => face.map((id, index) => edgeKey(id, face[(index + 1) % face.length]))));
  const loose = level.walls.filter(({ start, end }) => !boundaryEdges.has(edgeKey(start, end)));
  const components = new Map(level.vertices.map(({ id }) => [id, id]));
  for (const { start, end } of level.walls) {
    const group = components.get(end);
    for (const [id, marker] of components) if (marker === group) components.set(id, components.get(start)!);
  }
  const groups = new Set(components.values()).size;
  return { footprint: polygons.reduce((area, polygon) => area + signedArea(polygon), 0) / 1_000_000, loose,
    messages: [...(loose.length ? [`${loose.length} wall segment${loose.length === 1 ? "" : "s"} outside closed room boundaries`] : []),
      ...(groups > 1 ? ["Disconnected wall groups"] : []), ...(faces.length > level.rooms.length ? ["Unlabelled enclosed spaces"] : [])] };
}
