import type { FormEvent, ReactNode } from "react";
import { cloneRoom, mergeWalls, resizeRoom, setVertices, splitWall, type Selection } from "../../lib/studio/commands";
import { metres, openingTypes, roomTypes, type Level, type Material, type OpeningType, type RoomType, type Wall } from "../../lib/studio/document";
import { bounds, length, roomPolygon, vertexMap } from "../../lib/studio/planar";

export function Numeric({ name, label, value, min, max }: { name: string; label: string; value: number; min?: number; max?: number }) {
  return <label>{label}<input type="number" name={name} defaultValue={value} step="1" min={min} max={max} required /></label>;
}
const number = (data: FormData, key: string) => Number(data.get(key));
const value = (data: FormData, key: string) => String(data.get(key));

function Finish({ materials, name, label, initial }: { materials: Material[]; name: string; label: string; initial: string }) {
  return <label>{label}<select name={name} defaultValue={initial}>{materials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>;
}

export function Inspector({ level, materials, selections, select, change, remove }: {
  level: Level; materials: Material[]; selections: Selection[]; select: (item: Selection | null) => void;
  change: (message: string, operation: (level: Level) => Level) => boolean; remove: (selection: Selection) => void;
}) {
  const selection = selections.at(-1);
  const vertices = vertexMap(level);
  const room = selection?.kind === "room" ? level.rooms.find(({ id }) => id === selection.id) : undefined;
  const wall = selection?.kind === "wall" ? level.walls.find(({ id }) => id === selection.id) : undefined;
  const opening = selection?.kind === "opening" ? level.openings.find(({ id }) => id === selection.id) : undefined;
  const vertex = selection?.kind === "vertex" ? vertices.get(selection.id) : undefined;
  function apply(event: FormEvent<HTMLFormElement>, message: string, operation: (current: Level, data: FormData) => Level) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    change(message, (current) => operation(current, data));
  }

  let form: ReactNode;
  if (room) {
    const box = bounds(roomPolygon(level, room.boundary));
    form = <>
      <form onSubmit={(event) => apply(event, "Room updated.", (current, data) => {
        const next = resizeRoom(current, room, number(data, "x"), number(data, "y"), number(data, "width"), number(data, "depth"));
        return { ...next, rooms: next.rooms.map((entry) => entry.id === room.id ? { ...entry, name: value(data, "name").trim(), type: value(data, "type") as RoomType,
          floorMaterial: value(data, "floor"), ceilingMaterial: value(data, "ceiling") } : entry) };
      })}>
        <label>Room name<input defaultValue={room.name} name="name" required maxLength={80} /></label>
        <label>Room type<select name="type" defaultValue={room.type}>{roomTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
        <div className="drafting-fields">
          <Numeric name="x" label="Room X (mm)" value={box.x} /><Numeric name="y" label="Room Y (mm)" value={box.y} />
          <Numeric name="width" label="Width (mm)" min={100} value={box.width} /><Numeric name="depth" label="Depth (mm)" min={100} value={box.height} />
        </div>
        <Finish name="floor" label="Floor finish" initial={room.floorMaterial} materials={materials} />
        <Finish name="ceiling" label="Ceiling finish" initial={room.ceilingMaterial} materials={materials} />
        <button type="submit">Apply room properties</button>
        <button type="button" onClick={() => change("Room outline duplicated east of the plan.", (current) => cloneRoom(current, room))}>Duplicate room</button>
      </form>
      <p>Resizing or moving a room moves its shared corners and walls. Deleting a room label keeps the walls.</p>
    </>;
  }
  if (wall) {
    const a = vertices.get(wall.start)!;
    const b = vertices.get(wall.end)!;
    const size = length(a, b);
    const merge = selections.length === 2 && selections.every(({ kind }) => kind === "wall") ? level.walls.find(({ id }) => id === selections[0].id) : undefined;
    form = <>
      <p>Wall length: {metres(size).toFixed(2)} m</p>
      <form onSubmit={(event) => apply(event, "Wall updated.", (current, data) => {
        const next = setVertices(current, new Map([[a.id, { x: number(data, "ax"), y: number(data, "ay") }], [b.id, { x: number(data, "bx"), y: number(data, "by") }]]));
        return { ...next, walls: next.walls.map((entry) => entry.id === wall.id ? { ...entry, height: number(data, "height"),
          thickness: number(data, "thickness"), material: value(data, "material"), type: value(data, "wallType") as Wall["type"] } : entry) };
      })}>
        <div className="drafting-fields">
          <Numeric name="ax" label="Start X (mm)" value={a.x} /><Numeric name="ay" label="Start Y (mm)" value={a.y} />
          <Numeric name="bx" label="End X (mm)" value={b.x} /><Numeric name="by" label="End Y (mm)" value={b.y} />
          <Numeric name="height" label="Height (mm)" min={200} max={8000} value={wall.height} />
          <Numeric name="thickness" label="Thickness (mm)" min={50} max={1000} value={wall.thickness} />
        </div>
        <label>Wall type<select name="wallType" defaultValue={wall.type}><option>interior</option><option>exterior</option></select></label>
        <Finish materials={materials} label="Wall finish" initial={wall.material} name="material" />
        <button>Apply wall properties</button>
      </form>
      <form onSubmit={(event) => apply(event, "Wall split.", (current, data) => splitWall(current, wall, number(data, "split")))}>
        <Numeric name="split" label="Split from start (mm)" value={Math.max(1, Math.round(size / 2))} min={1} />
        <button>Split wall</button>
      </form>
      {merge && <button type="button" onClick={() => {
        if (change("Walls merged.", (current) => mergeWalls(current, wall, merge))) select({ kind: "wall", id: wall.id });
      }}>Merge selected walls</button>}
    </>;
  }
  if (opening) form = <form onSubmit={(event) => apply(event, "Opening updated.", (current, data) => ({
    ...current, openings: current.openings.map((entry) => entry.id === opening.id ? { ...entry, type: value(data, "type") as OpeningType,
      offset: number(data, "offset"), width: number(data, "width"), height: number(data, "height"), sill: number(data, "sill"), swing: value(data, "swing") as typeof opening.swing } : entry),
  }))}>
    <label>Opening type<select name="type" defaultValue={opening.type}>{openingTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
    <div className="drafting-fields">
      <Numeric name="offset" label="Offset (mm)" min={0} value={opening.offset} /><Numeric name="width" label="Width (mm)" min={100} value={opening.width} />
      <Numeric name="height" label="Height (mm)" min={100} value={opening.height} /><Numeric name="sill" label="Sill (mm)" min={0} value={opening.sill} />
    </div>
    <label>Swing hinge<select name="swing" defaultValue={opening.swing}><option>none</option><option>left</option><option>right</option></select></label>
    <button>Apply opening properties</button>
  </form>;
  if (vertex) form = <form onSubmit={(event) => apply(event, "Shared vertex moved.", (current, data) => setVertices(current, new Map([[vertex.id, { x: number(data, "x"), y: number(data, "y") }]])))}>
    <div className="drafting-fields"><Numeric name="x" label="Vertex X (mm)" value={vertex.x} /><Numeric name="y" label="Vertex Y (mm)" value={vertex.y} /></div>
    <button>Apply vertex position</button>
  </form>;

  return <div className="drafting-inspector">
    <label>Inspect object<select value={selection ? `${selection.kind}:${selection.id}` : ""} onChange={(event) => {
      const [kind, id] = event.target.value.split(":");
      select(id ? { kind: kind as Selection["kind"], id } : null);
    }}>
      <option value="">Choose an object</option>
      <optgroup label="Rooms">{level.rooms.map(({ id, name }) => <option key={id} value={`room:${id}`}>{name}</option>)}</optgroup>
      <optgroup label="Walls">{level.walls.map((entry, index) => <option key={entry.id} value={`wall:${entry.id}`}>Wall {index + 1}</option>)}</optgroup>
      <optgroup label="Openings">{level.openings.map((entry, index) => <option key={entry.id} value={`opening:${entry.id}`}>{entry.type} {index + 1}</option>)}</optgroup>
      <optgroup label="Furniture">{level.furniture.map((entry, index) => <option key={entry.id} value={`furniture:${entry.id}`}>{entry.catalogueId.replaceAll("-", " ")} {index + 1}</option>)}</optgroup>
      <optgroup label="Vertices">{level.vertices.map((entry, index) => <option key={entry.id} value={`vertex:${entry.id}`}>Corner {index + 1} ({entry.x}, {entry.y})</option>)}</optgroup>
    </select></label>
    {selections.length > 1 && <p>{selections.length} objects selected</p>}
    {form && <div key={JSON.stringify(room ? [room, roomPolygon(level, room.boundary)] : wall ? [wall, vertices.get(wall.start), vertices.get(wall.end)] : opening ?? vertex)}>{form}</div>}
    {form && selection && <button type="button" onClick={() => remove(selection)}>Delete {selection.kind}</button>}
    {!form && selection?.kind !== "furniture" && <p>Select an object to edit its dimensions and finishes. Shift-select two walls to merge them.</p>}
  </div>;
}
