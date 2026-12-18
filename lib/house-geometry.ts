import * as T from "three";
import { finishes, floorHeight, type HouseModel } from "./house";

const material = (color: string, emissive = "#000000") => new T.MeshStandardMaterial({ color, emissive, roughness: .82 });

export function createHouse(model: HouseModel, exploded: boolean) {
  const { width, depth, floors, roof, finish, lighting } = model;
  const group = new T.Group();
  const wall = material(finishes[finish].wall);
  const accent = material(finishes[finish].trim);
  const slab = material("#a28c76");
  const roofing = material("#3d3833");
  const glass = material(lighting === "Night" ? "#ffcd91" : "#617175", lighting === "Night" ? "#de822f" : "#000000");
  const base = material("#8a7965");
  const interior = material("#efddc8");

  function box(parent: T.Group, size: [number, number, number], position: [number, number, number], surface: T.Material) {
    const mesh = new T.Mesh(new T.BoxGeometry(...size), surface);
    mesh.position.set(...position);
    parent.add(mesh);
  }

  const spread = exploded ? 1.55 : 0;
  box(group, [width + 2.4, .27, depth + 2.8], [0, -.27, .35], base);
  box(group, [2.5, .07, 1.65], [width * .35, -.1, depth / 2 + .7], slab);
  floors.forEach((floor, index) => {
    const level = new T.Group();
    level.position.y = index * (floorHeight + spread);
    group.add(level);
    box(level, [width + .28, .28, depth + .25], [0, .02, 0], slab);
    const shell = new T.Group();
    shell.position.y = exploded ? .61 : 0;
    level.add(shell);
    const height = floorHeight - .28;
    const mid = height / 2 + .15;

    function facade(start: number, span: number, z: number, opening: "window" | "door") {
      const openingWidth = span * (opening === "door" ? .37 : .69);
      const side = (span - openingWidth) / 2;
      const sill = opening === "door" ? .04 : .61;
      const head = 2.47;
      const center = start + span / 2;
      box(shell, [side, height, .22], [start + side / 2, mid, z], wall);
      box(shell, [side, height, .22], [start + span - side / 2, mid, z], wall);
      box(shell, [openingWidth, sill, .22], [center, .15 + sill / 2, z], wall);
      box(shell, [openingWidth, height - head, .22], [center, .15 + (height + head) / 2, z], wall);
      box(shell, [openingWidth, head - sill, .18], [center, .15 + (head + sill) / 2, z], accent);
      box(shell, [openingWidth - .14, head - sill - .14, .19], [center, .15 + (head + sill) / 2, z], glass);
      box(shell, [.07, head - sill, .23], [center, .15 + (head + sill) / 2, z], accent);
    }

    const rearRooms = floor.rooms.filter((room) => room.z === 0);
    rearRooms.forEach((room) => facade(room.x - width / 2, room.width, -depth / 2, "window"));
    const frontRooms = floor.rooms.filter((room) => Math.abs(room.z + room.depth - depth) < .01);
    frontRooms.forEach((room) => facade(room.x - width / 2, room.width, depth / 2,
      room.kind === "service" && index === 0 ? "door" : "window"));
    box(shell, [.22, height, depth], [-width / 2, mid, 0], wall);
    box(shell, [.22, height, depth], [width / 2, mid, 0], wall);
    box(shell, [.13, height, 1.35], [width / 2 + .13, mid, depth * .24], accent);
    box(shell, [width * .66, .16, .77], [-width * .17, 2.67, depth / 2 + .29], roofing);

    const partitionHeight = exploded ? .86 : height;
    const partitionY = .15 + partitionHeight / 2;
    // Shared room boundaries create the partitions visible in the exploded view.
    floor.rooms.forEach((room) => {
      if (room.x > 0) box(shell, [.09, partitionHeight, room.depth], [room.x - width / 2, partitionY, room.z + room.depth / 2 - depth / 2], interior);
      if (room.z === 0 || room.z === 5) {
        const door = Math.min(.85, room.width / 4);
        const segment = (room.width - door) / 2;
        const z = (room.z === 0 ? room.depth : room.z) - depth / 2;
        box(shell, [segment, partitionHeight, .09], [room.x + segment / 2 - width / 2, partitionY, z], interior);
        box(shell, [segment, partitionHeight, .09], [room.x + room.width - segment / 2 - width / 2, partitionY, z], interior);
      }
    });
  });

  const roofY = floors.length * (floorHeight + spread);
  const overhang = .48;
  if (roof === "Flat") {
    box(group, [width + 2 * overhang, .32, depth + 2 * overhang], [0, roofY, 0], roofing);
    box(group, [width + .4, .12, depth + .4], [0, roofY + .17, 0], accent);
  } else {
    const halfDepth = depth / 2 + overhang;
    const slope = Math.atan(.36);
    const rise = halfDepth * .36;
    const gable = new T.Shape().moveTo(-halfDepth, 0).lineTo(0, rise).lineTo(halfDepth, 0).closePath();
    const solid = new T.Mesh(new T.ExtrudeGeometry(gable, { depth: width, bevelEnabled: false }), wall);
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
    materials.add(object.material);
  });
  materials.forEach((surface) => surface.dispose());
}
