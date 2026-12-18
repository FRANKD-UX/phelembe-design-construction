import type { BuildingDocument, Level } from "./document";
import { bounds, vertexMap } from "./planar";
import { validateDocument } from "./validation";

export type LocalProject = { id: string; design: BuildingDocument; preview: string };
const thumbnails = new WeakMap<Level, string>();

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local storage request failed."));
  });
}

function complete(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error("Local storage transaction failed."));
  });
}

export async function openProjectDatabase() {
  const request = indexedDB.open("phelembe-house-studio", 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore("projects", { keyPath: "id" });
    request.result.createObjectStore("preferences");
  };
  const db = await result(request);
  db.onversionchange = () => db.close();
  return db;
}

function thumbnail(design: BuildingDocument) {
  const floor = design.levels.reduce((a, b) => a.elevation < b.elevation ? a : b);
  if (!floor.walls.length) return "";
  const cached = thumbnails.get(floor);
  if (cached) return cached;
  const image = document.createElement("canvas");
  image.width = 160; image.height = 100;
  const sheet = image.getContext("2d");
  if (!sheet) return "";
  sheet.fillStyle = "#f3ede5";
  sheet.fillRect(0, 0, image.width, image.height);
  const box = bounds(floor.vertices);
  const scale = Math.min(140 / Math.max(1, box.width), 80 / Math.max(1, box.height));
  const left = (image.width - box.width * scale) / 2;
  const top = (image.height - box.height * scale) / 2;
  const vertices = vertexMap(floor);
  sheet.strokeStyle = "#70191d";
  sheet.lineWidth = 1.6;
  sheet.beginPath();
  for (const wall of floor.walls) {
    const start = vertices.get(wall.start)!;
    const end = vertices.get(wall.end)!;
    sheet.moveTo(left + (start.x - box.x) * scale, top + (start.y - box.y) * scale);
    sheet.lineTo(left + (end.x - box.x) * scale, top + (end.y - box.y) * scale);
  }
  sheet.stroke();
  const preview = image.toDataURL("image/png");
  thumbnails.set(floor, preview);
  return preview;
}

export async function saveLocalProject(db: IDBDatabase, design: BuildingDocument, active = true) {
  const preview = thumbnail(design);
  const transaction = db.transaction(["projects", "preferences"], "readwrite");
  const finished = complete(transaction);
  transaction.objectStore("projects").put({ id: design.id, design, preview } satisfies LocalProject);
  if (active) transaction.objectStore("preferences").put(design.id, "last-project");
  await finished;
}

export async function listLocalProjects(db: IDBDatabase): Promise<LocalProject[]> {
  const rows: LocalProject[] = await result(db.transaction("projects").objectStore("projects").getAll());
  return rows.flatMap((row) => {
    try {
      const design = validateDocument(row.design);
      return [{ id: design.id, design, preview: typeof row.preview === "string" && /^data:image\/png;base64,[a-z\d+/=]+$/i.test(row.preview) ? row.preview : "" }];
    } catch { return []; }
  }).sort((a, b) => b.design.updatedAt.localeCompare(a.design.updatedAt));
}

export async function restoreLocalProject(db: IDBDatabase) {
  const id = await result(db.transaction("preferences").objectStore("preferences").get("last-project"));
  if (typeof id !== "string") return null;
  const row: LocalProject | undefined = await result(db.transaction("projects").objectStore("projects").get(id));
  return row ? validateDocument(row.design) : null;
}

export async function deleteLocalProject(db: IDBDatabase, id: string) {
  const transaction = db.transaction(["projects", "preferences"], "readwrite");
  const finished = complete(transaction);
  const preference = transaction.objectStore("preferences");
  const last = preference.get("last-project");
  last.onsuccess = () => { if (last.result === id) preference.delete("last-project"); };
  transaction.objectStore("projects").delete(id);
  await finished;
}
