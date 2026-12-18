import * as T from "three";
import { finishes } from "./house";
import { metres, type BuildingDocument } from "./studio/document";
import { bounds, length, vertexMap } from "./studio/planar";
import { wallPanels } from "./studio/walls";

const material = (color: string, emissive = "#000000") => new T.MeshStandardMaterial({ color, emissive, roughness: .82 });

/** Guided architectural presentation of the canonical preset geometry. */
export function createHouse(model: BuildingDocument, exploded: boolean) {
  const group = new T.Group();
  const { width: widthMm, height: depthMm } = bounds(model.levels.flatMap((level) => level.vertices));
  const width = metres(widthMm);
  const depth = metres(depthMm);
  const finish = model.levels[0].walls.find((wall) => wall.type === "exterior")?.material;
  const preset = Object.entries(finishes).find(([name]) => name.toLowerCase() === finish)?.[1] ?? finishes.Plaster;
  const wallSurface = material(preset.wall);
  const accent = material(preset.trim);
  const slab = material("#a28c76");
  const roofing = material("#3d3833");
  const night = model.settings.lighting === "Night";
  const glass = material(night ? "#ffcd91" : "#617175", night ? "#de822f" : "#000000");
  const base = material("#8a7965");
  const interior = material("#efddc8");

  function box(parent: T.Group, size: [number, number, number], position: [number, number, number], surface: T.Material) {
    if (size.some((value) => value <= 0)) return;
    const mesh = new T.Mesh(new T.BoxGeometry(...size), surface);
    mesh.position.set(...position);
    parent.add(mesh);
  }

  const spread = exploded ? 1.55 : 0;
  box(group, [width + 2.4, .27, depth + 2.8], [0, -.27, .35], base);
  box(group, [2.5, .07, 1.65], [width * .35, -.1, depth / 2 + .7], slab);
  model.levels.forEach((floor, index) => {
    const level = new T.Group();
    level.position.y = metres(floor.elevation) + index * spread;
    group.add(level);
    box(level, [width + .28, metres(floor.slab), depth + .25], [0, .02, 0], slab);
    const shell = new T.Group();
    shell.position.y = exploded ? .61 : 0;
    level.add(shell);
    const vertices = vertexMap(floor);

    for (const wall of floor.walls) {
      const a = vertices.get(wall.start)!;
      const b = vertices.get(wall.end)!;
      const run = length(a, b);
      const outside = wall.type === "exterior";
      const surface = outside ? wallSurface : interior;
      const height = exploded && !outside ? Math.min(860, wall.height) : wall.height;
      const openings = floor.openings.filter((opening) => opening.wall === wall.id);
      const wallGroup = new T.Group();
      wallGroup.name = wall.id;
      wallGroup.position.set(metres(a.x) - width / 2, .15, metres(a.y) - depth / 2);
      wallGroup.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
      shell.add(wallGroup);
      for (const { start, end, base, top } of wallPanels(run, height, openings)) {
        box(wallGroup, [metres(end - start), metres(top - base), metres(wall.thickness)],
          [metres((start + end) / 2), metres((base + top) / 2), 0], surface);
      }
      for (const opening of outside ? openings : []) {
        const span = metres(opening.width);
        const rise = metres(opening.height);
        const center = metres(opening.offset) + span / 2;
        const mid = metres(opening.sill) + rise / 2;
        for (const side of [-1, 1]) {
          box(wallGroup, [.07, rise, .18], [center + side * (span - .07) / 2, mid, 0], accent);
          box(wallGroup, [span - .14, .07, .18], [center, mid + side * (rise - .07) / 2, 0], accent);
        }
        box(wallGroup, [span - .14, rise - .14, .19], [center, mid, 0], glass);
        box(wallGroup, [.07, rise, .23], [center, mid, 0], accent);
      }
    }
    // Guided presentation accents, independent of the editable structure.
    box(shell, [.13, metres(floor.ceiling), 1.35], [width / 2 + .13, metres(floor.ceiling) / 2 + .15, depth * .24], accent);
    box(shell, [width * .66, .16, .77], [-width * .17, 2.67, depth / 2 + .29], roofing);
  });

  const roof = model.roofs[0];
  const top = model.levels.find((level) => level.id === roof.level)!;
  const roofY = metres(top.elevation + top.ceiling + top.slab) + model.levels.length * spread;
  const overhang = metres(roof.overhang);
  if (roof.type === "Flat") {
    box(group, [width + 2 * overhang, .32, depth + 2 * overhang], [0, roofY, 0], roofing);
    box(group, [width + .4, .12, depth + .4], [0, roofY + .17, 0], accent);
  } else {
    const halfDepth = depth / 2 + overhang;
    const slope = T.MathUtils.degToRad(roof.pitch);
    const rise = halfDepth * Math.tan(slope);
    const gable = new T.Shape().moveTo(-halfDepth, 0).lineTo(0, rise).lineTo(halfDepth, 0).closePath();
    const solid = new T.Mesh(new T.ExtrudeGeometry(gable, { depth: width, bevelEnabled: false }), wallSurface);
    solid.rotation.y = -Math.PI / 2;
    solid.position.set(width / 2, roofY, 0);
    group.add(solid);
    [-1, 1].forEach((side) => {
      const panel = new T.Mesh(new T.BoxGeometry(width + 2 * overhang, .19, Math.hypot(halfDepth, rise)), roofing);
      panel.rotation.x = side * slope;
      panel.position.set(0, roofY + rise / 2 + .08, side * halfDepth / 2);
      group.add(panel);
    });
  }
  return group;
}

export function disposeHouse(group: T.Group) {
  const materials = new Set<T.Material>();
  group.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    object.geometry.dispose();
    for (const surface of [object.material].flat() as T.Material[]) materials.add(surface);
  });
  materials.forEach((surface) => surface.dispose());
}
