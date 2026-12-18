import { floorHeight, houseModel, type HouseConfig } from "../house";
import { blankBuilding, blankLevel, mm, type Level, type Opening, type Point, type RoomType } from "./document";
import { length, roomPolygon, vertexMap } from "./planar";
import { addRoom, insertWalls } from "./topology";
import { validateDocument } from "./validation";

const presetDate = "2026-01-01T00:00:00.000Z";
const rectangle = (x: number, y: number, right: number, bottom: number): Point[] => [{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }];

/** Retain the approved room allocation while replacing implicit walls and apertures with entities. */
export function quickDocument(config: HouseConfig, id = "quick-design", timestamp = presetDate) {
  let serial = 0;
  const nextId = () => `${id}-${++serial}`;
  const preset = houseModel(config);
  const width = mm(preset.width);
  const depth = mm(preset.depth);
  const finish = config.finish.toLowerCase();
  const levels = preset.floors.map(({ name, rooms }, index) => {
    let level = blankLevel(nextId(), name, mm(floorHeight * index));
    for (const room of rooms) {
      const type: RoomType = room.kind === "bed" ? "Bedroom" : room.kind === "hall" ? "Passage" :
        room.name === "Bath" ? "Bathroom" : room.name === "Kitchen" ? "Kitchen" : room.kind === "living" ? "Lounge" :
          room.name === "Entry" ? "Entrance hall" : "Custom room";
      level = addRoom(level, rectangle(mm(room.x), mm(room.z), mm(room.x + room.width), mm(room.z + room.depth)), room.name, type, nextId);
    }
    const outline = rectangle(0, 0, width, depth);
    level = insertWalls(level, outline.map((point, corner) => [point, outline[(corner + 1) % outline.length]]), nextId);
    const vertices = vertexMap(level);
    const openings: Opening[] = [];
    const walls = level.walls.map((wall) => {
      const a = vertices.get(wall.start)!;
      const b = vertices.get(wall.end)!;
      const horizontal = a.y === b.y;
      const outside = horizontal ? a.y === 0 || a.y === depth : a.x === b.x && (a.x === 0 || a.x === width);
      if (horizontal) {
        const run = length(a, b);
        const owner = level.rooms.find((room) => {
          const polygon = roomPolygon(level, room.boundary);
          return polygon.some((vertex, corner) => vertex.id === a.id && polygon[(corner + 1) % polygon.length].id === b.id ||
            vertex.id === b.id && polygon[(corner + 1) % polygon.length].id === a.id);
        });
        const door = outside && a.y === depth && index === 0 && (owner?.name === "Entry" || owner?.name === "Stairs");
        const partitionDoor = a.y === 3650 && owner?.type !== "Passage" || a.y === 5000;
        if ((outside && owner || partitionDoor) && run >= 800) {
          const glazing = outside && !door;
          const openingWidth = Math.round(glazing ? run * .69 : door ? run * .37 : Math.min(850, run / 4));
          openings.push({ id: nextId(), wall: wall.id, offset: Math.round((run - openingWidth) / 2), width: openingWidth,
            type: glazing ? "Wide window" : "Single door", sill: glazing ? 610 : 0,
            height: glazing ? 1860 : outside ? 2470 : 2100, swing: glazing ? "none" : "left" });
        }
      }
      return outside ? { ...wall, type: "exterior" as const, material: finish, thickness: 220 } : { ...wall, thickness: 90 };
    });
    return { ...level, walls, openings } satisfies Level;
  });
  return validateDocument({ ...blankBuilding(id, timestamp), name: "Quick Design concept", levels,
    roofs: [{ id: nextId(), level: levels[levels.length - 1].id, type: config.roof === "Flat" ? "Flat" : "Gable", pitch: config.roof === "Flat" ? 0 : 20, overhang: 480, material: "roof-tiles" }],
    settings: { lighting: config.lighting },
  });
}
