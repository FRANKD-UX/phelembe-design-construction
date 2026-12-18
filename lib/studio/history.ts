import { date, type BuildingDocument } from "./document";
import { validateDocument } from "./validation";

export type History = { past: BuildingDocument[]; present: BuildingDocument; future: BuildingDocument[] };
export const startHistory = (present: BuildingDocument): History => ({ present, past: [], future: [] });

export function commit(history: History, command: (document: BuildingDocument) => BuildingDocument, timestamp = date()): History {
  const draft = command(history.present);
  if (draft === history.present) return history;
  const present = validateDocument({ ...draft, updatedAt: timestamp });
  return { past: [...history.past.slice(-39), history.present], present, future: [] };
}

export function undo({ past, present, future }: History): History {
  if (!past.length) return { past, present, future };
  return { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] };
}

export function redo({ past, present, future }: History): History {
  if (!future.length) return { past, present, future };
  return { past: [...past, present], present: future[0], future: future.slice(1) };
}
