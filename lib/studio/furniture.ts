import type { Furniture, Level, Point } from "./document";
import { contains, intersections, length, roomPolygon, vertexMap } from "./planar";
import { enclosedFaces, polygonsOverlap } from "./topology";

export function furnitureTransform(item: Furniture) {
  const rotation = item.rotation * Math.PI / 180;
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  return (x: number, y: number): Point => ({ x: item.position.x + x * cos - y * sin, y: item.position.y + x * sin + y * cos });
}

export function furnitureQuad(transform: (x: number, y: number) => Point, left: number, front: number, right: number, back: number) {
  return [transform(left, front), transform(right, front), transform(right, back), transform(left, back)];
}

export function furnitureFootprint(item: Furniture) {
  return furnitureQuad(furnitureTransform(item), -item.width / 2, -item.depth / 2, item.width / 2, item.depth / 2);
}

export function furnitureWarnings(level: Level) {
  if (!level.furniture.length) return [];
  const walls = vertexMap(level);
  const wallFootprints = level.walls.map((wall) => {
    const a = walls.get(wall.start)!, b = walls.get(wall.end)!;
    const run = length(a, b);
    const offset = { x: -(b.y - a.y) / run * wall.thickness / 2, y: (b.x - a.x) / run * wall.thickness / 2 };
    return [{ x: a.x + offset.x, y: a.y + offset.y }, { x: b.x + offset.x, y: b.y + offset.y },
      { x: b.x - offset.x, y: b.y - offset.y }, { x: a.x - offset.x, y: a.y - offset.y }];
  });
  const floorFaces = enclosedFaces(level).map((boundary) => roomPolygon(level, boundary));
  const shapes = level.furniture.map((item) => ({ item, shape: furnitureFootprint(item) }));
  const warnings = new Map<string, Set<string>>();
  function add(id: string, message: string) {
    if (!warnings.has(id)) warnings.set(id, new Set());
    warnings.get(id)!.add(message);
  }
  for (const [index, { item, shape }] of shapes.entries()) {
    if (wallFootprints.some((wall) => polygonsOverlap(wall, shape))) add(item.id, "Overlaps a wall or its opening clearance");
    if (!floorFaces.some((face) => shape.every((point, corner) => contains(face, point) && !face.some((a, i) =>
      intersections(a, face[(i + 1) % face.length], point, shape[(corner + 1) % shape.length]).some(({ first, second }) => first > 0 && first < 1 && second > 0 && second < 1))))) {
      add(item.id, "Outside one enclosed room");
    }
    for (const other of shapes.slice(0, index)) if (polygonsOverlap(shape, other.shape)) {
      add(item.id, "Overlaps another furniture object"); add(other.item.id, "Overlaps another furniture object");
    }
  }
  return [...warnings.entries()].map(([id, messages]) => ({ id, messages: [...messages] }));
}
