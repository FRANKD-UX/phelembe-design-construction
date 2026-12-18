import type { Level, Point } from "./document";

export const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
export const pointKey = ({ x, y }: Point) => `${x},${y}`;
export const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
export const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export const rounded = (p: Point) => ({ x: Math.round(p.x), y: Math.round(p.y) });
export const interpolate = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function projection(a: Point, b: Point, p: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const square = dx * dx + dy * dy;
  return square ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / square : 0;
}

export function onSegment(a: Point, b: Point, p: Point) {
  return cross(a, b, p) === 0 && projection(a, b, p) >= 0 && projection(a, b, p) <= 1;
}

/** Intersection parameters along both closed segments; collinear contacts are returned as endpoints. */
export function intersections(a: Point, b: Point, c: Point, d: Point): { point: Point; first: number; second: number }[] {
  if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
      Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) return [];
  const divisor = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (!divisor) {
    if (cross(a, b, c) !== 0 || cross(a, b, d) !== 0) return [];
    const shared = new Map([a, b, c, d].filter((p) => onSegment(a, b, p) && onSegment(c, d, p)).map((p) => [pointKey(p), p]));
    return [...shared.values()].map((point) => ({ point, first: projection(a, b, point), second: projection(c, d, point) }));
  }
  const first = cross(c, d, a) / divisor;
  const second = -cross(a, b, c) / divisor;
  if (first < 0 || first > 1 || second < 0 || second > 1) return [];
  return [{ point: interpolate(a, b, first), first, second }];
}

export function signedArea(polygon: readonly Point[]) {
  return polygon.reduce((sum, point, index) => {
    const next = polygon[(index + 1) % polygon.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0) / 2;
}

export function contains(polygon: readonly Point[], point: Point, boundary = true) {
  let inside = false;
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index];
    const b = polygon[(index + 1) % polygon.length];
    if (onSegment(a, b, point)) return boundary;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < a.x + (b.x - a.x) * (point.y - a.y) / (b.y - a.y)) inside = !inside;
  }
  return inside;
}

export function simplePolygon(polygon: readonly Point[]) {
  if (polygon.length < 3 || new Set(polygon.map(pointKey)).size !== polygon.length || !signedArea(polygon)) return false;
  for (let first = 0; first < polygon.length; first++) {
    for (let second = first + 2; second < polygon.length; second++) {
      if (first === 0 && second === polygon.length - 1) continue;
      if (intersections(polygon[first], polygon[first + 1], polygon[second], polygon[(second + 1) % polygon.length]).length) return false;
    }
    const prev = polygon[(first + polygon.length - 1) % polygon.length];
    const point = polygon[first];
    const next = polygon[(first + 1) % polygon.length];
    if (cross(prev, point, next) === 0 && projection(prev, point, next) < 1) return false;
  }
  return true;
}

export const edgeKey = (a: string, b: string) => a < b ? `${a}|${b}` : `${b}|${a}`;
export const vertexMap = (level: Level) => new Map(level.vertices.map((vertex) => [vertex.id, vertex]));
export const roomPolygon = (level: Level, boundary: readonly string[]) => {
  const vertices = vertexMap(level);
  return boundary.map((id) => vertices.get(id)!);
};

export function bounds(points: readonly Point[]) {
  if (!points.length) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const { x, y } of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function roomSchedule(level: Level) {
  return level.rooms.map((room) => {
    const polygon = roomPolygon(level, room.boundary);
    return { ...room, polygon, area: Math.abs(signedArea(polygon)) / 1_000_000, bounds: bounds(polygon) };
  });
}
