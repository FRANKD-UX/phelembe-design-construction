import type { BuildingDocument, Level, Opening, Point } from "./document";
import { bounds, contains, interpolate, length, projection, roomPolygon, vertexMap } from "./planar";
import type { StairConnection } from "./storeys";
import { enclosedFaces } from "./topology";
import { triangulate } from "./mesh";

export type WalkPose = Point & { elevation: number };
const bodyRadius = 160;
const climb = 220;
const cellSize = 2400;
const key = (x: number, y: number) => `${x},${y}`;

type Obstacle = { a: Point; b: Point; base: number; top: number; width: number; run: number; openings: Opening[] };

function indexWalls(levels: Level[]) {
  const grid = new Map<string, Obstacle[]>();
  for (const floor of levels) {
    const points = vertexMap(floor);
    for (const wall of floor.walls) {
      const a = points.get(wall.start)!, b = points.get(wall.end)!;
      const run = length(a, b);
      const obstacle = { a, b, base: floor.elevation, top: floor.elevation + wall.height, width: wall.thickness, run,
        openings: floor.openings.filter(({ wall: parent }) => parent === wall.id) };
      const count = Math.ceil(run / (cellSize / 2));
      const covered = new Set<string>();
      for (let step = 0; step <= count; step++) {
        const sample = interpolate(a, b, step / count);
        const x = Math.floor(sample.x / cellSize), y = Math.floor(sample.y / cellSize);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) covered.add(key(x + dx, y + dy));
      }
      for (const cell of covered) {
        if (!grid.has(cell)) grid.set(cell, []);
        grid.get(cell)!.push(obstacle);
      }
    }
  }
  return grid;
}

function isPassage(opening: Opening) {
  return opening.type.endsWith("door") && opening.sill <= 35;
}

/** Construct collision and support surfaces from exact centre lines, apertures, slabs and stair treads. */
export function createWalkthrough(design: Pick<BuildingDocument, "levels">, stairs: StairConnection[]) {
  const walls = indexWalls(design.levels);
  const floors = design.levels.map((floor) => ({
    id: floor.id, elevation: floor.elevation, ceiling: floor.ceiling,
    faces: enclosedFaces(floor).map((boundary) => roomPolygon(floor, boundary)),
    holes: stairs.filter(({ destination }) => destination === floor.id).flatMap(({ layout }) => layout?.footprints ?? []),
  }));
  const steps = stairs.flatMap(({ layout, source }) => {
    const start = floors.find(({ id }) => id === source)!;
    return layout?.steps.map((step) => ({ polygon: step.polygon, elevation: start.elevation + step.top })) ?? [];
  });

  function clear(point: WalkPose, eye: number) {
    const cell = key(Math.floor(point.x / cellSize), Math.floor(point.y / cellSize));
    for (const wall of walls.get(cell) ?? []) {
      if (point.elevation + eye + 70 <= wall.base || point.elevation >= wall.top) continue;
      const t = projection(wall.a, wall.b, point);
      const closest = interpolate(wall.a, wall.b, Math.max(0, Math.min(1, t)));
      if (length(point, closest) >= wall.width / 2 + bodyRadius) continue;
      const along = t * wall.run;
      const margin = bodyRadius + 38;
      const opening = wall.openings.find((opening) => isPassage(opening) && along - margin >= opening.offset && along + margin <= opening.offset + opening.width &&
        point.elevation >= wall.base + opening.sill - 35 && point.elevation + eye + 70 <= wall.base + opening.sill + opening.height);
      if (!opening) return false;
    }
    return true;
  }

  function support(position: Point, current: number, eye: number) {
    const available: number[] = [];
    for (const floor of floors) {
      if (Math.abs(floor.elevation - current) > climb || eye + 75 > floor.ceiling) continue;
      if (floor.faces.some((face) => contains(face, position)) && !floor.holes.some((hole) => contains(hole, position, false))) available.push(floor.elevation);
    }
    for (const step of steps) if (Math.abs(step.elevation - current) <= climb && contains(step.polygon, position)) available.push(step.elevation);
    return available.length ? Math.max(...available) : null;
  }

  function spawn(id: string, eye: number): WalkPose | null {
    const floor = floors.find((entry) => entry.id === id);
    if (!floor || eye + 75 > floor.ceiling) return null;
    for (const face of floor.faces) {
      const box = bounds(face);
      const candidates = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }, ...triangulate(face).map(([a, b, c]) => ({
        x: (face[a].x + face[b].x + face[c].x) / 3, y: (face[a].y + face[b].y + face[c].y) / 3,
      }))];
      for (const point of candidates) {
        const state = { ...point, elevation: floor.elevation };
        if (contains(face, point, false) && !floor.holes.some((hole) => contains(hole, point)) && clear(state, eye)) return state;
      }
    }
    return null;
  }

  function move(start: WalkPose, dx: number, dy: number, eye: number): WalkPose {
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 55));
    let pose = start;
    function tryStep(x: number, y: number) {
      const next = { x, y, elevation: pose.elevation };
      const under = support(next, pose.elevation, eye);
      if (under === null) return false;
      next.elevation = under;
      if (!clear(next, eye)) return false;
      pose = next;
      return true;
    }
    for (let step = 0; step < count; step++) {
      const x = pose.x + dx / count, y = pose.y + dy / count;
      if (tryStep(x, y)) continue;
      const horizontal = dx !== 0 && tryStep(x, pose.y);
      const vertical = dy !== 0 && tryStep(pose.x, y);
      if (!horizontal && !vertical) break;
    }
    return pose;
  }

  return { spawn, move };
}
