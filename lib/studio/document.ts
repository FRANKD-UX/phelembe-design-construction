export type Point = { x: number; y: number };
export type Vertex = Point & { id: string };
export type Wall = { id: string; start: string; end: string; thickness: number; height: number; material: string; type: "interior" | "exterior" };
export const openingTypes = ["Single door", "Double door", "Sliding door", "Garage door", "Window", "Wide window", "Full-height glazing"] as const;
export type OpeningType = (typeof openingTypes)[number];
export type Opening = { id: string; wall: string; type: OpeningType; offset: number; width: number; height: number; sill: number; swing: "left" | "right" | "none" };
export const roomTypes = ["Bedroom", "Main bedroom", "Bathroom", "En-suite", "Kitchen", "Pantry", "Scullery", "Lounge", "Dining room", "Study", "Office", "Garage", "Laundry", "Walk-in closet", "Passage", "Entrance hall", "Storage", "Gym", "Entertainment room", "Patio", "Custom room"] as const;
export type RoomType = (typeof roomTypes)[number];
export type Room = { id: string; name: string; type: RoomType; boundary: string[]; floorMaterial: string; ceilingMaterial: string };
export type Furniture = { id: string; catalogueId: string; position: Point; rotation: number; width: number; depth: number; height: number; material: string };
export type Stair = { id: string; destination: string; position: Point; rotation: number; width: number; run: number; landing: number; configuration: "Straight" | "L-shaped" | "U-shaped" };
export type Level = {
  id: string; name: string; elevation: number; slab: number; ceiling: number;
  vertices: Vertex[]; walls: Wall[]; rooms: Room[]; openings: Opening[]; furniture: Furniture[]; stairs: Stair[];
};
export type Roof = { id: string; level: string; type: "Flat" | "Gable" | "Hip" | "Shed"; pitch: number; overhang: number; material: string; room?: string };
export type Material = { id: string; name: string; color: string; finish: "matte" | "glass" | "metal" };
export type BuildingDocument = {
  schemaVersion: 1; id: string; name: string; createdAt: string; updatedAt: string; units: "mm";
  levels: Level[]; roofs: Roof[]; materials: Material[]; settings: { lighting: "Day" | "Evening" | "Night" }; notes: string;
};

export const limits = {
  coordinate: 150_000, levels: 8, vertices: 450, walls: 450, rooms: 100, openings: 320,
  furniture: 250, stairs: 16, roofs: 32, materials: 64, fileBytes: 2_000_000,
} as const;

export const materialPalette: Material[] = [
  { id: "plaster", name: "Plaster", color: "#ded0bf", finish: "matte" },
  { id: "brick", name: "Face brick", color: "#a36c52", finish: "matte" },
  { id: "concrete", name: "Concrete", color: "#a28c76", finish: "matte" },
  { id: "stone", name: "Stone", color: "#a99a8c", finish: "matte" },
  { id: "timber", name: "Timber", color: "#91715a", finish: "matte" },
  { id: "glass", name: "Glass", color: "#789399", finish: "glass" },
  { id: "metal", name: "Metal", color: "#5b5149", finish: "metal" },
  { id: "roof-tiles", name: "Roof tiles", color: "#3d3833", finish: "matte" },
  { id: "paint", name: "Interior paint", color: "#efddc8", finish: "matte" },
  { id: "floor-tiles", name: "Floor tiles", color: "#d9c4ad", finish: "matte" },
];

export const mm = (metres: number) => Math.round(metres * 1_000);
export const metres = (millimetres: number) => millimetres / 1_000;
export const makeId = () => crypto.randomUUID();
export const date = () => new Date().toISOString();

export function blankLevel(id = makeId(), name = "Ground floor", elevation = 0): Level {
  return { id, name, elevation, slab: 280, ceiling: 2_870, vertices: [], walls: [], rooms: [], openings: [], furniture: [], stairs: [] };
}

export function blankBuilding(id = makeId(), timestamp = date()): BuildingDocument {
  return {
    schemaVersion: 1, id, name: "Untitled design", createdAt: timestamp, updatedAt: timestamp, units: "mm",
    levels: [blankLevel(`${id}-ground`)], roofs: [], materials: materialPalette.map((material) => ({ ...material })), settings: { lighting: "Day" }, notes: "",
  };
}

export function editLevel(document: BuildingDocument, id: string, update: (level: Level) => Level): BuildingDocument {
  return { ...document, levels: document.levels.map((level) => level.id === id ? update(level) : level) };
}
