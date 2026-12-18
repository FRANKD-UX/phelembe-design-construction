import { limits, makeId, type Level, type Point, type Room, type RoomType, type Vertex, type Wall } from "./document";
import { contains, edgeKey, interpolate, intersections, length, pointKey, projection, roomPolygon, rounded, signedArea, simplePolygon, vertexMap } from "./planar";

type Segment = { wall: Wall; a: Vertex; b: Vertex; cuts: Map<string, { vertex: Vertex; t: number }> };
type WallFinish = Pick<Wall, "thickness" | "height" | "material" | "type">;

/** Insert wall segments as one planar-graph transaction. Earlier walls win coincident stretches. */
export function insertWalls(level: Level, paths: [Point, Point][], id = makeId, finish: Partial<WallFinish> = {}): Level {
  if (paths.length + level.walls.length > limits.walls * 2) throw new Error("Too many wall segments.");
  const vertices = new Map(level.vertices.map((vertex) => [pointKey(vertex), vertex]));
  const existing = vertexMap(level);
  function vertexAt(point: Point) {
    const position = rounded(point);
    const key = pointKey(position);
    const known = vertices.get(key);
    if (known) return known;
    const vertex = { ...position, id: id() };
    vertices.set(key, vertex);
    return vertex;
  }

  function segment(wall: Wall, a: Vertex, b: Vertex): Segment {
    if (a.id === b.id) throw new Error("A wall needs two different endpoints.");
    return { wall, a, b, cuts: new Map([[a.id, { vertex: a, t: 0 }], [b.id, { vertex: b, t: 1 }]]) };
  }

  const segments = level.walls.map((wall) => segment(wall, existing.get(wall.start)!, existing.get(wall.end)!));
  for (const [start, end] of paths) {
    const a = vertexAt(start);
    const b = vertexAt(end);
    segments.push(segment({ id: id(), start: a.id, end: b.id, thickness: 120, height: level.ceiling, material: "paint", type: "interior", ...finish }, a, b));
  }

  function cut(target: Segment, vertex: Vertex, t: number) {
    if (!target.cuts.has(vertex.id)) target.cuts.set(vertex.id, { vertex, t });
  }

  for (let first = 0; first < segments.length; first++) {
    for (let second = Math.max(first + 1, level.walls.length); second < segments.length; second++) {
      const a = segments[first];
      const b = segments[second];
      for (const intersection of intersections(a.a, a.b, b.a, b.b)) {
        const vertex = vertexAt(intersection.point);
        cut(a, vertex, intersection.first);
        cut(b, vertex, intersection.second);
      }
      // Rounded snap points on diagonal walls can be up to sqrt(0.5) mm off the line.
      for (const [source, target] of [[a, b], [b, a]] as const) {
        for (const vertex of [source.a, source.b]) {
          const t = projection(target.a, target.b, vertex);
          if (t > 0 && t < 1 && length(interpolate(target.a, target.b, t), vertex) <= Math.SQRT1_2) cut(target, vertex, t);
        }
      }
    }
  }

  const walls = new Map<string, Wall>();
  const wallCuts = new Map<string, Vertex[]>();
  const attachments = new Map<string, { wall: Wall; from: number; to: number; run: number; reversed: boolean }[]>();
  const used = new Set<string>();
  for (const { wall, a, b, cuts } of segments) {
    const chain = [...cuts.values()].sort((left, right) => left.t - right.t);
    const originalRun = length(a, b);
    wallCuts.set(edgeKey(wall.start, wall.end), chain.map(({ vertex }) => vertex));
    const pieces: NonNullable<ReturnType<typeof attachments.get>> = [];
    for (let index = 1; index < chain.length; index++) {
      const previous = chain[index - 1];
      const next = chain[index];
      const start = previous.vertex.id;
      const end = next.vertex.id;
      const key = edgeKey(start, end);
      const part = walls.get(key) ?? { ...wall, id: index === 1 ? wall.id : id(), start, end };
      walls.set(key, part);
      used.add(start);
      used.add(end);
      pieces.push({ wall: part, from: previous.t * originalRun, to: next.t * originalRun,
        run: length(previous.vertex, next.vertex), reversed: part.start !== start });
    }
    attachments.set(wall.id, pieces);
  }

  const rooms = level.rooms.map((room) => ({
    ...room,
    boundary: room.boundary.flatMap((start, index) => {
      const end = room.boundary[(index + 1) % room.boundary.length];
      const chain = wallCuts.get(edgeKey(start, end));
      if (!chain) return [start];
      const ordered = chain[0].id === start ? chain : [...chain].reverse();
      return ordered.slice(0, -1).map((vertex) => vertex.id);
    }),
  }));
  const openings = level.openings.map((opening) => {
    const piece = attachments.get(opening.wall)?.find(({ from, to }) => opening.offset >= from - .01 && opening.offset + opening.width <= to + .01);
    if (!piece) throw new Error("A junction would split an opening. Move the opening first.");
    const start = opening.offset - piece.from;
    const offset = Math.max(0, Math.round(piece.reversed ? piece.run - start - opening.width : start));
    const swing = piece.reversed && opening.swing !== "none" ? (opening.swing === "left" ? "right" : "left") : opening.swing;
    return { ...opening, wall: piece.wall.id, offset, swing };
  });
  return { ...level, vertices: [...vertices.values()].filter(({ id }) => used.has(id)), walls: [...walls.values()], rooms, openings };
}

/** Follow each directed half-edge with the room on its positive-area side. */
export function enclosedFaces(level: Level): string[][] {
  const vertices = vertexMap(level);
  const neighbors = new Map<string, string[]>();
  for (const { start, end } of level.walls) {
    for (const [a, b] of [[start, end], [end, start]]) {
      if (!neighbors.has(a)) neighbors.set(a, []);
      neighbors.get(a)!.push(b);
    }
  }
  for (const [id, adjacent] of neighbors) {
    const origin = vertices.get(id)!;
    const angle = (point: Vertex) => Math.atan2(point.y - origin.y, point.x - origin.x);
    adjacent.sort((a, b) => angle(vertices.get(a)!) - angle(vertices.get(b)!));
  }

  const faces: string[][] = [];
  const visited = new Set<string>();
  for (const [start, adjacent] of neighbors) for (const next of adjacent) {
    const walk: string[] = [];
    let a = start;
    let b = next;
    while (!visited.has(`${a}>${b}`)) {
      visited.add(`${a}>${b}`);
      walk.push(a);
      const outgoing = neighbors.get(b)!;
      const turn = outgoing[(outgoing.indexOf(a) - 1 + outgoing.length) % outgoing.length];
      a = b;
      b = turn;
    }
    // A spur produces an out-and-back pair on the face. Its footprint is still enclosed.
    for (let index = 0; walk.length > 2 && index < walk.length;) {
      if (walk[index] !== walk[(index + 2) % walk.length]) { index++; continue; }
      walk.splice(index, 1);
      walk.splice(index % walk.length, 1);
      index = 0;
    }
    const polygon = walk.map((id) => vertices.get(id)!);
    if (signedArea(polygon) > 0 && simplePolygon(polygon)) faces.push(walk);
  }
  return faces;
}

export function polygonsOverlap(first: Point[], second: Point[]) {
  if (first.some((p) => contains(second, p, false)) || second.some((p) => contains(first, p, false))) return true;
  // Test edge midpoints for polygons whose vertices all land on each other's boundary.
  for (const [a, b] of [[first, second], [second, first]]) {
    if (a.some((point, index) => contains(b, interpolate(point, a[(index + 1) % a.length], .5), false))) return true;
  }
  for (const [index, a] of first.entries()) for (const [other, c] of second.entries()) {
    const b = first[(index + 1) % first.length];
    const d = second[(other + 1) % second.length];
    if (intersections(a, b, c, d).some(({ first, second }) => first > 0 && first < 1 && second > 0 && second < 1 && (b.x - a.x) * (d.y - c.y) !== (b.y - a.y) * (d.x - c.x))) return true;
  }
  return first.every((p) => contains(second, p)) && second.every((p) => contains(first, p));
}

export function addRoom(level: Level, polygon: Point[], name: string, type: RoomType, id = makeId): Level {
  const points = polygon.map(rounded);
  if (!simplePolygon(points)) throw new Error("Draw a closed outline without crossing or repeated corners.");
  if (level.rooms.some((room) => polygonsOverlap(points, roomPolygon(level, room.boundary)))) throw new Error("Room outlines cannot overlap.");
  const next = insertWalls(level, points.map((point, index) => [point, points[(index + 1) % points.length]]), id);
  const byPoint = new Map(next.vertices.map((vertex) => [pointKey(vertex), vertex]));
  const corners = points.map((point) => byPoint.get(pointKey(point))?.id);
  const boundary = enclosedFaces(next).find((face) => corners.every((corner) => corner !== undefined && face.includes(corner)) &&
    Math.abs(Math.abs(signedArea(points)) - signedArea(roomPolygon(next, face))) <= 1);
  if (!boundary) throw new Error("The outline crosses walls that divide it into separate spaces.");
  const room: Room = { id: id(), name, type, boundary, floorMaterial: "floor-tiles", ceilingMaterial: "paint" };
  return { ...next, rooms: [...next.rooms, room] };
}

export function discoverRooms(level: Level, id = makeId): Level {
  const faces = enclosedFaces(level).map((boundary) => ({ boundary, polygon: roomPolygon(level, boundary) }));
  const rooms = level.rooms.map((room) => {
    const outline = roomPolygon(level, room.boundary);
    const inside = faces.filter(({ polygon }) => polygon.every((point, index) => contains(outline, point) &&
      contains(outline, interpolate(point, polygon[(index + 1) % polygon.length], .5))));
    if (inside.length < 2 || Math.abs(inside.reduce((total, { polygon }) => total + signedArea(polygon), 0) - Math.abs(signedArea(outline))) > 1) return room;
    const largest = inside.reduce((a, b) => signedArea(a.polygon) >= signedArea(b.polygon) ? a : b);
    return { ...room, boundary: largest.boundary };
  });
  const known = rooms.map((room) => roomPolygon(level, room.boundary));
  for (const { boundary, polygon } of faces) {
    if (known.some((room) => polygonsOverlap(polygon, room))) continue;
    rooms.push({ id: id(), name: `Room ${rooms.length + 1}`, type: "Custom room", boundary, floorMaterial: "floor-tiles", ceilingMaterial: "paint" });
    known.push(polygon);
  }
  return { ...level, rooms };
}
