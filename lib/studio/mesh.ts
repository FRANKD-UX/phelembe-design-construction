import { metres, type Level, type Point, type Roof, type Wall } from "./document";
import { bounds, cross, interpolate, length, roomPolygon, samePoint, signedArea, vertexMap } from "./planar";
import { enclosedFaces } from "./topology";
import { wallPanels } from "./walls";
import type { StairLayout } from "./storeys";
import { furnitureSolids } from "./catalogue";

export type Part = "foundation" | "slab" | "floor" | "walls" | "ceiling" | "stair" | "furniture" | "roof structure" | "roof covering";
export type MeshPart = { part: Part; material: string; positions: number[] };
type Triangle = [number, number, number];
type XYZ = [number, number, number];

/** Deterministic ear clipping on simple polygons. Collinear vertices remain valid inputs. */
export function triangulate(points: Point[]): Triangle[] {
  const winding = Math.sign(signedArea(points));
  if (!winding) return [];
  const remaining = points.map((_, index) => index);
  if (winding < 0) remaining.reverse();
  const triangles: Triangle[] = [];
  while (remaining.length > 3) {
    let clipped = false;
    for (let index = 0; index < remaining.length; index++) {
      const a = remaining[(index + remaining.length - 1) % remaining.length];
      const b = remaining[index];
      const c = remaining[(index + 1) % remaining.length];
      if (cross(points[a], points[b], points[c]) === 0) {
        remaining.splice(index, 1); clipped = true; break;
      }
      if (cross(points[a], points[b], points[c]) < 0) continue;
      const containsVertex = remaining.some((other) => {
        if (other === a || other === b || other === c) return false;
        const p = points[other];
        return cross(points[a], points[b], p) >= 0 && cross(points[b], points[c], p) >= 0 && cross(points[c], points[a], p) >= 0;
      });
      if (containsVertex) continue;
      triangles.push([a, b, c]); remaining.splice(index, 1); clipped = true; break;
    }
    if (!clipped) throw new Error("A surface couldn't be triangulated. Check its boundary for crossings.");
  }
  if (cross(points[remaining[0]], points[remaining[1]], points[remaining[2]]) > 0) triangles.push(remaining as Triangle);
  return triangles;
}

function accumulator() {
  const batches = new Map<string, MeshPart>();
  function append(part: Part, material: string, ...triangle: XYZ[]) {
    const key = `${part}:${material}`;
    const entry = batches.get(key) ?? { part, material, positions: [] };
    for (const [x, elevation, y] of triangle) entry.positions.push(metres(x), metres(elevation), metres(y));
    batches.set(key, entry);
  }
  return {
    prism(part: Part, material: string, polygon: Point[], base: number | ((point: Point) => number), top: number | ((point: Point) => number)) {
      const outline = polygon.filter((point, index) => !samePoint(point, polygon[(index + 1) % polygon.length]));
      if (outline.length < 3 || Math.abs(signedArea(outline)) < .001) return;
      const points = signedArea(outline) < 0 ? outline.reverse() : outline;
      const lower = points.map((point): XYZ => [point.x, typeof base === "number" ? base : base(point), point.y]);
      const higher = points.map((point): XYZ => [point.x, typeof top === "number" ? top : top(point), point.y]);
      for (const [a, b, c] of triangulate(points)) {
        append(part, material, lower[a], lower[b], lower[c]);
        append(part, material, higher[a], higher[c], higher[b]);
      }
      for (let a = 0; a < points.length; a++) {
        const b = (a + 1) % points.length;
        append(part, material, lower[a], higher[a], higher[b], lower[a], higher[b], lower[b]);
      }
    },
    finish() {
      return [...batches.values()].filter(({ positions }) => positions.length).map((batch) => {
        if (batch.positions.length % 9 || batch.positions.some((value) => !Number.isFinite(value))) throw new Error("Invalid mesh coordinates.");
        return batch;
      });
    },
  };
}

type End = { wall: Wall; dx: number; dy: number; left: Point; right: Point; reach: number };

/** Angular sectors share miter points, including T- and cross-junctions. */
function wallJoints(level: Level) {
  const vertices = vertexMap(level);
  const ends = new Map<string, End[]>();
  const result = new Map<string, { start: End; end: End }>();
  for (const wall of level.walls) {
    const a = vertices.get(wall.start)!;
    const b = vertices.get(wall.end)!;
    const run = length(a, b);
    const openings = level.openings.filter((opening) => opening.wall === wall.id);
    const nearStart = Math.min(run / 2, ...openings.map(({ offset }) => offset));
    const nearEnd = Math.min(run / 2, ...openings.map(({ offset, width }) => run - offset - width));
    function at(point: Point, target: Point, id: string, space: number) {
      const dx = (target.x - point.x) / run;
      const dy = (target.y - point.y) / run;
      const half = wall.thickness / 2;
      const end = { wall, dx, dy, left: { x: point.x - dy * half, y: point.y + dx * half },
        right: { x: point.x + dy * half, y: point.y - dx * half }, reach: Math.min(run * .45, Math.max(0, space), 2 * wall.thickness) };
      if (!ends.has(id)) ends.set(id, []);
      ends.get(id)!.push(end);
      return end;
    }
    result.set(wall.id, { start: at(a, b, a.id, nearStart), end: at(b, a, b.id, nearEnd) });
  }
  for (const [id, list] of ends) {
    if (list.length < 2) continue;
    const point = vertices.get(id)!;
    list.sort((a, b) => Math.atan2(a.dy, a.dx) - Math.atan2(b.dy, b.dx));
    const corners = list.map((a, index) => {
      const b = list[(index + 1) % list.length];
      const divisor = a.dx * b.dy - a.dy * b.dx;
      const midpoint = interpolate(a.left, b.right, .5);
      if (Math.abs(divisor) < 1e-8) return midpoint;
      const t = ((b.right.x - a.left.x) * b.dy - (b.right.y - a.left.y) * b.dx) / divisor;
      const p = { x: a.left.x + t * a.dx, y: a.left.y + t * a.dy };
      const q = (p.x - b.right.x) * b.dx + (p.y - b.right.y) * b.dy;
      if (Math.abs(t) <= a.reach && Math.abs(q) <= b.reach) return p;
      // Very acute turns or almost-endpoint apertures use a short shared bevel.
      const safe = Math.min(a.reach, b.reach, length(point, midpoint));
      const distance = length(point, midpoint);
      return distance ? interpolate(point, midpoint, safe / distance) : point;
    });
    list.forEach((end, index) => {
      end.left = corners[index];
      end.right = corners[(index + corners.length - 1) % corners.length];
    });
  }
  return result;
}

function subtractOpenings(outline: Point[], holes: Point[][]) {
  if (!holes.length) return [outline];
  let pieces = triangulate(outline).map((triangle) => triangle.map((index) => outline[index]));
  for (const hole of holes) {
    const clip = signedArea(hole) > 0 ? hole : [...hole].reverse();
    const boundsOfHole = bounds(clip);
    pieces = pieces.flatMap((piece) => {
      const box = bounds(piece);
      if (box.x >= boundsOfHole.x + boundsOfHole.width || box.x + box.width <= boundsOfHole.x ||
          box.y >= boundsOfHole.y + boundsOfHole.height || box.y + box.height <= boundsOfHole.y) return [piece];
      let inside = piece;
      const outside: Point[][] = [];
      for (const [index, a] of clip.entries()) {
        if (!inside.length) break;
        const b = clip[(index + 1) % clip.length];
        const keep: Point[] = [];
        const cut: Point[] = [];
        for (const [i, current] of inside.entries()) {
          const next = inside[(i + 1) % inside.length];
          const value = cross(a, b, current);
          const following = cross(a, b, next);
          if (value >= 0) keep.push(current);
          if (value <= 0) cut.push(current);
          if (value * following < 0) {
            const boundaryPoint = interpolate(current, next, value / (value - following));
            keep.push(boundaryPoint); cut.push(boundaryPoint);
          }
        }
        if (cut.length >= 3 && Math.abs(signedArea(cut)) > .01) outside.push(cut);
        inside = keep;
      }
      return outside;
    });
  }
  return pieces;
}

export function levelMesh(level: Level, foundation: boolean, incoming: StairLayout[] = [], outgoing: StairLayout[] = []): MeshPart[] {
  const builder = accumulator();
  const vertices = vertexMap(level);
  const joints = wallJoints(level);
  const faces = enclosedFaces(level).map((face) => roomPolygon(level, face));
  const openingsAbove = outgoing.flatMap(({ footprints }) => footprints);
  const stairwells = incoming.flatMap(({ footprints }) => footprints);
  for (const polygon of faces) {
    if (foundation) builder.prism("foundation", "stone", polygon, -level.slab - 220, -level.slab);
    for (const piece of subtractOpenings(polygon, stairwells)) builder.prism("slab", "concrete", piece, -level.slab, 0);
  }
  for (const room of level.rooms) {
    const polygon = roomPolygon(level, room.boundary);
    for (const piece of subtractOpenings(polygon, stairwells)) builder.prism("floor", room.floorMaterial, piece, 1, 15);
    for (const piece of subtractOpenings(polygon, openingsAbove)) builder.prism("ceiling", room.ceilingMaterial, piece, level.ceiling - 22, level.ceiling - 2);
  }
  for (const layout of outgoing) for (const step of layout.steps) builder.prism("stair", "timber", step.polygon, step.base, step.top);
  for (const item of level.furniture) for (const solid of furnitureSolids(item)) builder.prism("furniture", solid.material, solid.polygon, solid.base, solid.top);
  for (const wall of level.walls) {
    const a = vertices.get(wall.start)!;
    const b = vertices.get(wall.end)!;
    const run = length(a, b);
    const normal = { x: -(b.y - a.y) / run, y: (b.x - a.x) / run };
    const anchor = joints.get(wall.id)!;
    const section = (offset: number, half: number): [Point, Point] => {
      const origin = interpolate(a, b, offset / run);
      return [{ x: origin.x + normal.x * half, y: origin.y + normal.y * half }, { x: origin.x - normal.x * half, y: origin.y - normal.y * half }];
    };
    const openings = level.openings.filter((opening) => opening.wall === wall.id);
    for (const { start, end, base, top } of wallPanels(run, wall.height, openings)) {
      const [leftStart, rightStart] = start === 0 ? [anchor.start.left, anchor.start.right] : section(start, wall.thickness / 2);
      const [leftEnd, rightEnd] = end === run ? [anchor.end.right, anchor.end.left] : section(end, wall.thickness / 2);
      builder.prism("walls", wall.material, [rightStart, rightEnd, leftEnd, leftStart], base, top);
    }
    function apertureBox(start: number, end: number, half: number, base: number, top: number, material: string) {
      if (start >= end || base >= top) return;
      const [leftStart, rightStart] = section(start, half);
      const [leftEnd, rightEnd] = section(end, half);
      builder.prism("walls", material, [rightStart, rightEnd, leftEnd, leftStart], base, top);
    }
    for (const opening of openings) {
      const start = opening.offset;
      const end = start + opening.width;
      const top = opening.sill + opening.height;
      const trim = Math.min(38, opening.height / 5, opening.width / 5);
      const half = wall.thickness / 2 - 2;
      apertureBox(start, start + trim, half, opening.sill, top, "metal");
      apertureBox(end - trim, end, half, opening.sill, top, "metal");
      apertureBox(start + trim, end - trim, half, top - trim, top, "metal");
      const glazed = opening.type.includes("indow") || opening.type.includes("glazing");
      if (glazed) {
        apertureBox(start + trim, end - trim, half, opening.sill, opening.sill + trim, "metal");
        apertureBox(start + trim, end - trim, 6, opening.sill + trim, top - trim, "glass");
      }
    }
  }
  return builder.finish();
}

export function roofMesh(level: Level, roof: Roof, sectional = false): { parts: MeshPart[]; note?: string } {
  const builder = accumulator();
  const room = roof.room ? level.rooms.find(({ id }) => id === roof.room) : undefined;
  const source = room ? [roomPolygon(level, room.boundary)] : enclosedFaces(level).map((face) => roomPolygon(level, face));
  if (!source.length) return { parts: [], note: "Roof requires a closed outline." };
  const box = bounds(source.flat());
  const rectangular = Math.abs(source.reduce((total, polygon) => total + Math.abs(signedArea(polygon)), 0) - box.width * box.height) < 1;
  const base = Math.max(level.ceiling, ...level.walls.map(({ height }) => height));
  const overhang = sectional ? 0 : roof.overhang;
  let note = sectional && roof.overhang ? "Overhang is omitted for independent roof sections on the same floor." : undefined;
  function plate(shape: Point[], rise: (point: Point) => number) {
    builder.prism("roof structure", "timber", shape, base, (point) => base + 100 + rise(point));
    builder.prism("roof covering", roof.material, shape, (point) => base + 101 + rise(point), (point) => base + 180 + rise(point));
  }
  if (rectangular) {
    const x = box.x - overhang;
    const y = box.y - overhang;
    const w = box.width + 2 * overhang;
    const d = box.height + 2 * overhang;
    const rect = (top: number, depth: number) => [{ x, y: top }, { x: x + w, y: top }, { x: x + w, y: top + depth }, { x, y: top + depth }];
    const slope = Math.tan(roof.pitch * Math.PI / 180);
    if (roof.type === "Gable") {
      plate(rect(y, d / 2), (point) => (point.y - y) * slope);
      plate(rect(y + d / 2, d / 2), (point) => (y + d - point.y) * slope);
    } else if (roof.type === "Shed") plate(rect(y, d), (point) => (point.y - y) * slope);
    else if (roof.type === "Hip") {
      const span = Math.min(w, d) / 2;
      const nw = { x, y }, ne = { x: x + w, y }, sw = { x, y: y + d }, se = { x: x + w, y: y + d };
      const first = { x: x + span, y: y + span }, last = { x: x + w - span, y: y + d - span };
      const rise = (point: Point) => Math.min(point.x - x, x + w - point.x, point.y - y, y + d - point.y) * slope;
      const facets = w >= d ? [[nw, ne, last, first], [ne, se, last], [se, sw, first, last], [sw, nw, first]] :
        [[nw, ne, first], [ne, se, last, first], [se, sw, last], [sw, nw, first, last]];
      facets.forEach((facet) => plate(facet.filter((point, index) => facet.findIndex((p) => p.x === point.x && p.y === point.y) === index), rise));
    } else plate(rect(y, d), () => 0);
  } else {
    if (roof.type !== "Flat" || roof.overhang) note = "Irregular roof outline shown as a flat roof without overhang.";
    for (const polygon of source) plate(signedArea(polygon) < 0 ? [...polygon].reverse() : polygon, () => 0);
  }
  return { parts: builder.finish(), note };
}
