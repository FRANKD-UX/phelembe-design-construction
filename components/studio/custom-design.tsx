"use client";

import { useState, type FormEvent } from "react";
import { type BuildingDocument, editLevel } from "../../lib/studio/document";
import { commit, redo, startHistory, undo } from "../../lib/studio/history";
import { FloorPlan } from "../floor-plan";

export const disclaimer = "This design is a conceptual visualisation intended for planning and consultation. It is not a certified architectural drawing, structural engineering design, or approved construction plan. Professional assessment and applicable approvals are required before construction.";

export default function CustomDesign({ initial }: { initial: BuildingDocument }) {
  const [history, setHistory] = useState(() => startHistory(initial));
  const [message, setMessage] = useState("");
  const document = history.present;
  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const roomId = String(values.get("room"));
    const name = String(values.get("name")).trim();
    const level = document.levels.find((level) => level.rooms.some((room) => room.id === roomId));
    if (!level || !name) return;
    setHistory(commit(history, (previous) => editLevel(previous, level.id, (floor) => ({
      ...floor, rooms: floor.rooms.map((room) => room.id === roomId ? { ...room, name } : room),
    }))));
    setMessage("Room renamed.");
  }

  return <section aria-label="Custom Design workspace">
    <h2>{document.name}</h2>
    <button type="button" disabled={!history.past.length} onClick={() => setHistory(undo(history))}>Undo</button>{" "}
    <button type="button" disabled={!history.future.length} onClick={() => setHistory(redo(history))}>Redo</button>
    {document.levels.some(({ rooms }) => rooms.length) && <form onSubmit={rename}>
      <label>Room <select name="room">{document.levels.flatMap((floor) => floor.rooms.map((room) =>
        <option key={room.id} value={room.id}>{floor.name}: {room.name}</option>))}</select></label>{" "}
      <label>New room name <input name="name" required maxLength={80} /></label>{" "}
      <button>Rename room</button>
    </form>}
    <FloorPlan model={document} />
    <p role="status">{message}</p>
    <p className="studio-disclaimer">{disclaimer}</p>
  </section>;
}
