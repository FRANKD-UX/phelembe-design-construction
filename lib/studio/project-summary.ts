import type { BuildingDocument } from "./document";
import { roomSchedule } from "./planar";

export const disclaimer = "This design is a conceptual visualisation intended for planning and consultation. It is not a certified architectural drawing, structural engineering design, or approved construction plan. Professional assessment and applicable approvals are required before construction.";

export function projectSummary(design: BuildingDocument) {
  const floors = [...design.levels].sort((a, b) => a.elevation - b.elevation).map((level) => ({ level, rooms: roomSchedule(level) }));
  const rooms = floors.flatMap((floor) => floor.rooms);
  const used = new Set(design.levels.flatMap((level) => [
    ...level.walls.map((wall) => wall.material), ...level.rooms.flatMap((room) => [room.floorMaterial, room.ceilingMaterial]), ...level.furniture.map((item) => item.material),
  ]));
  design.roofs.forEach(({ material }) => used.add(material));
  return { floors, rooms: rooms.length, area: rooms.reduce((total, room) => total + room.area, 0),
    beds: rooms.filter(({ type }) => type === "Bedroom" || type === "Main bedroom").length,
    baths: rooms.filter(({ type }) => type === "Bathroom" || type === "En-suite").length,
    roofs: [...new Set(design.roofs.map(({ type }) => type))], materials: design.materials.filter(({ id }) => used.has(id)).map(({ name }) => name),
  };
}

export function quoteForProject(design: BuildingDocument) {
  const summary = projectSummary(design);
  return ["Hello Phelembe Design & Construction, I’d like a quotation for my House Studio concept.", "", `Project: ${design.name}`,
    `Storeys: ${summary.floors.length}`, `Bedrooms: ${summary.beds}`, `Bathrooms: ${summary.baths}`, `Rooms: ${summary.rooms}`,
    `Approximate floor area: ${summary.area.toFixed(2)} m² (wall centre lines)`, `Roof preferences: ${summary.roofs.join(", ") || "Not specified"}`,
    `Material preferences: ${summary.materials.join(", ") || "Not specified"}`, `Customer notes: ${design.notes.trim() || "None"}`].join("\n");
}

export function projectFilename(name: string) {
  return name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 75) || "design";
}

export function downloadBlob(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}
