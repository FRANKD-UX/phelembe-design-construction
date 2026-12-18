import { useState, type FormEvent } from "react";
import { limits, makeId, metres, type BuildingDocument, type Level, type Point, type Roof, type Stair } from "../../lib/studio/document";
import { checkStair, type StairConnection } from "../../lib/studio/storeys";
import { Numeric } from "./inspector";

const text = (data: FormData, key: string) => String(data.get(key));
const number = (data: FormData, key: string) => Number(data.get(key));

export function StoreyTools({ level, document, add, remove, update, reference, setReference }: {
  level: Level; document: BuildingDocument; add: (duplicate: boolean) => void; remove: () => void;
  update: (level: Level) => void; reference: boolean; setReference: (checked: boolean) => void;
}) {
  return <details className="drafting-schedule">
    <summary>Storeys and reference outlines</summary>
    <div className="drafting-toolbar">
      <button disabled={document.levels.length >= limits.levels} onClick={() => add(false)}>Add floor</button>
      <button disabled={document.levels.length >= limits.levels} onClick={() => add(true)}>Duplicate floor</button>
      <button disabled={document.levels.length < 2} onClick={remove}>Delete floor</button>
      <label className="drafting-toggle"><input type="checkbox" checked={reference} onChange={(event) => setReference(event.target.checked)} /> Adjacent floor outlines</label>
    </div>
    <form key={`${level.id}/${level.name}/${level.elevation}/${level.slab}/${level.ceiling}`} className="drafting-form-wrap" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const ceiling = number(data, "ceiling");
      update({ ...level, name: text(data, "floorName").trim(), elevation: number(data, "elevation"), slab: number(data, "slab"), ceiling,
        walls: level.walls.map((wall) => wall.height === level.ceiling ? { ...wall, height: ceiling } : wall) });
    }}>
      <label>Floor name<input name="floorName" defaultValue={level.name} required maxLength={80} /></label>
      <div className="drafting-fields" data-wide>
        <Numeric name="elevation" label="Floor elevation (mm)" value={level.elevation} min={-15000} max={60000} />
        <Numeric name="slab" label="Slab thickness (mm)" value={level.slab} min={80} max={1000} />
        <Numeric name="ceiling" label="Ceiling height (mm)" value={level.ceiling} min={1700} max={8000} />
      </div>
      <button>Apply floor properties</button>
    </form>
  </details>;
}

export function StairTools({ level, floors, connections, position, change }: {
  level: Level; floors: Level[]; connections: StairConnection[]; position: Point | null;
  change: (message: string, operation: (current: Level) => Level) => boolean;
}) {
  const [editing, setEditing] = useState("");
  const item = level.stairs.find(({ id }) => id === editing);
  const above = floors.filter(({ elevation }) => elevation > level.elevation).sort((a, b) => a.elevation - b.elevation);
  const [selected, setSelected] = useState("");
  const destination = above.find(({ id }) => id === selected) ?? above.find(({ id }) => id === item?.destination) ?? above[0];
  if (!destination) return <p>Add a higher floor and draft its walls before connecting a staircase.</p>;
  const stairIssue = connections.find(({ stair }) => stair.id === item?.id)?.issue;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget);
    const stair: Stair = { id: item?.id ?? makeId(), destination: destination.id, position: { x: number(value, "x"), y: number(value, "y") },
      width: number(value, "width"), run: number(value, "run"), landing: number(value, "landing"), rotation: number(value, "rotation"),
      configuration: text(value, "configuration") as Stair["configuration"] };
    if (change(item ? "Stair updated." : "Stair connected.", (current) => {
      const { issue } = checkStair(current, destination, stair);
      if (issue) throw new Error(issue);
      return { ...current, stairs: item ? current.stairs.map((st) => st.id === item.id ? stair : st) : [...current.stairs, stair] };
    })) setEditing(stair.id);
  }
  return <>
    <label>Staircase<select value={item?.id ?? ""} onChange={(event) => { setEditing(event.target.value); setSelected(""); }}>
      <option value="">New staircase</option>{level.stairs.map((stair, index) => <option key={stair.id} value={stair.id}>{stair.configuration} {index + 1}</option>)}
    </select></label>
    <label>Destination floor<select value={destination.id} onChange={(event) => setSelected(event.target.value)}>{above.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
    <p>Rise: {metres(destination.elevation - level.elevation).toFixed(2)} m. Adjust floor elevations to change the rise.</p>
    <form key={`${JSON.stringify(item)}/${position?.x}/${position?.y}`} onSubmit={submit}>
      <label>Stair configuration<select name="configuration" defaultValue={item?.configuration ?? "Straight"}><option>Straight</option><option>L-shaped</option><option>U-shaped</option></select></label>
      <div className="drafting-fields">
        <Numeric name="x" label="Stair X (mm)" value={position?.x ?? item?.position.x ?? 900} />
        <Numeric name="y" label="Stair Y (mm)" value={position?.y ?? item?.position.y ?? 1400} />
        <Numeric name="rotation" label="Orientation (°)" value={item?.rotation ?? 0} min={0} max={359} />
        <Numeric name="width" label="Stair width (mm)" value={item?.width ?? 950} min={600} max={4000} />
        <Numeric name="run" label="Available run (mm)" value={item?.run ?? 3100} min={1000} max={15000} />
        <Numeric name="landing" label="Landing (mm)" value={item?.landing ?? 1100} min={600} max={4000} />
      </div>
      <button>{item ? "Apply staircase" : "Connect staircase"}</button>
    </form>
    {stairIssue && <p role="status">{stairIssue}</p>}
    {item && <button onClick={() => { if (change("Staircase deleted.", (current) => ({ ...current, stairs: current.stairs.filter(({ id }) => id !== item.id) }))) setEditing(""); }}>Delete staircase</button>}
  </>;
}

export function RoofTools({ document, level, change }: {
  document: BuildingDocument; level: Level; change: (message: string, operation: (current: BuildingDocument) => BuildingDocument) => boolean;
}) {
  const [selected, setSelected] = useState("");
  const sections = document.roofs.filter(({ level: floor }) => floor === level.id);
  const item = sections.find(({ id }) => id === selected);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const room = text(data, "roofRoom");
    const roof: Roof = { id: item?.id ?? makeId(), level: level.id, type: text(data, "roofType") as Roof["type"], pitch: number(data, "pitch"),
      overhang: number(data, "overhang"), material: text(data, "roofFinish"), ...(room ? { room } : {}) };
    if (change(item ? "Roof section updated." : "Roof section added.", (current) => {
      if (sections.some((other) => other.id !== roof.id && (!other.room || !roof.room || other.room === roof.room))) throw new Error("Use one whole-floor roof or separate sections on distinct rooms.");
      return { ...current, roofs: item ? current.roofs.map((entry) => entry.id === item.id ? roof : entry) : [...current.roofs, roof] };
    })) setSelected(roof.id);
  }
  return <details className="drafting-schedule">
    <summary>Roof sections ({sections.length})</summary>
    <div className="drafting-form-wrap">
      <label>Roof section<select value={item?.id ?? ""} onChange={(event) => setSelected(event.target.value)}>
        <option value="">New section</option>{sections.map((roof, index) => <option key={roof.id} value={roof.id}>{roof.type} section {index + 1}</option>)}
      </select></label>
      <form key={JSON.stringify(item) ?? "new"} onSubmit={save}>
        <div className="drafting-fields" data-wide>
          <label>Roof footprint<select defaultValue={item?.room ?? ""} name="roofRoom"><option value="">Whole floor</option>{level.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
          <label>Roof type<select defaultValue={item?.type ?? "Flat"} name="roofType"><option>Flat</option><option>Gable</option><option>Hip</option><option>Shed</option></select></label>
          <Numeric name="pitch" label="Pitch (°)" value={item?.pitch ?? 20} min={0} max={65} />
          <Numeric name="overhang" label="Overhang (mm)" value={item?.overhang ?? 300} min={0} max={1800} />
          <label>Roof material<select defaultValue={item?.material ?? "roof-tiles"} name="roofFinish">{document.materials.map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}</select></label>
        </div>
        <button>{item ? "Apply roof section" : "Add roof section"}</button>
      </form>
      {item && <button onClick={() => {
        if (change("Roof section deleted.", (current) => ({ ...current, roofs: current.roofs.filter(({ id }) => id !== item.id) }))) setSelected("");
      }}>Delete roof section</button>}
      <p>Pitched forms use rectangular footprints. Irregular outlines are shown flat. Multi-section roofs are independent and use no overhang at their edges.</p>
    </div>
  </details>;
}
