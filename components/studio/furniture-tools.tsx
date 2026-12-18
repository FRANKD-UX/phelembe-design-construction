import { useState, type FormEvent } from "react";
import { catalogue, catalogueObject } from "../../lib/studio/catalogue";
import { editLevel, makeId, type BuildingDocument, type Furniture, type Level, type Point } from "../../lib/studio/document";
import { Numeric } from "./inspector";

export default function FurnitureTools({ level, document, selected, position, apply, select, messages }: {
  level: Level; document: BuildingDocument; selected?: string; position: Point | null;
  apply: (message: string, operation: (current: BuildingDocument) => BuildingDocument) => boolean;
  select: (id: string) => void; messages: string[];
}) {
  const item = level.furniture.find(({ id }) => id === selected);
  const [choice, setChoice] = useState(catalogue[0].objects[0].id);
  const template = catalogueObject(item?.catalogueId ?? choice);
  const [custom, setCustom] = useState(false);
  const material = document.materials.find(({ id }) => id === item?.material);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const number = (key: string) => Number(fields.get(key));
    const finish = String(fields.get("material"));
    const color = String(fields.get("color")).toLowerCase();
    const id = item?.id ?? makeId();
    if (apply(item ? "Furniture updated." : "Furniture placed.", (previous) => {
      const colourMaterial = custom ? previous.materials.find((material) => material.color.toLowerCase() === color && material.finish === "matte") ??
        { id: makeId(), name: `Custom ${color}`, color, finish: "matte" as const } : undefined;
      const next = colourMaterial && !previous.materials.includes(colourMaterial) ? { ...previous, materials: [...previous.materials, colourMaterial] } : previous;
      const object: Furniture = { id, catalogueId: item?.catalogueId ?? choice, material: colourMaterial?.id ?? finish,
        position: { x: number("x"), y: number("y") }, rotation: number("rotation"), width: number("width"), depth: number("depth"), height: number("height") };
      return editLevel(next, level.id, (floor) => ({ ...floor, furniture: item ? floor.furniture.map((existing) => existing.id === id ? object : existing) : [...floor.furniture, object] }));
    })) { setCustom(false); select(id); }
  }

  return <>
    {item ? <h3>{template?.name ?? item.catalogueId.replaceAll("-", " ")}</h3> : <label>Furniture catalogue<select value={choice} onChange={(event) => setChoice(event.target.value)}>
      {catalogue.map(({ category, objects }) => <optgroup key={category} label={category}>{objects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</optgroup>)}
    </select></label>}
    <form key={`${JSON.stringify(item)}/${choice}/${position?.x}/${position?.y}`} onSubmit={save}>
      <div className="drafting-fields">
        <Numeric name="x" label="Furniture X (mm)" value={position?.x ?? item?.position.x ?? 2000} />
        <Numeric name="y" label="Furniture Y (mm)" value={position?.y ?? item?.position.y ?? 2000} />
        <Numeric name="width" label="Furniture width (mm)" value={item?.width ?? template?.width ?? 600} min={50} max={8000} />
        <Numeric name="depth" label="Furniture depth (mm)" value={item?.depth ?? template?.depth ?? 600} min={50} max={8000} />
        <Numeric name="height" label="Furniture height (mm)" value={item?.height ?? template?.height ?? 600} min={50} max={5000} />
        <Numeric name="rotation" label="Furniture rotation (°)" value={item?.rotation ?? 0} min={0} max={359} />
      </div>
      <label>Furniture material<select name="material" defaultValue={item?.material ?? (document.materials.some(({ id }) => id === "timber") ? "timber" : document.materials[0]?.id)} disabled={custom}>
        {document.materials.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label className="drafting-toggle"><input type="checkbox" checked={custom} onChange={(event) => setCustom(event.target.checked)} /> Custom furniture colour</label>
      {custom && <label>Furniture colour<input type="color" name="color" defaultValue={material?.color ?? "#975c4c"} /></label>}
      <button>{item ? "Apply furniture properties" : "Place furniture"}</button>
    </form>
    {item && <div className="drafting-toolbar">
      <button onClick={() => {
        const copy = { ...item, id: makeId(), position: { x: item.position.x + 350, y: item.position.y + 350 } };
        if (apply("Furniture duplicated.", (previous) => editLevel(previous, level.id, (floor) => ({ ...floor, furniture: [...floor.furniture, copy] })))) select(copy.id);
      }}>Duplicate furniture</button>
      <button onClick={() => {
        if (apply("Furniture deleted.", (previous) => editLevel(previous, level.id, (floor) => ({ ...floor, furniture: floor.furniture.filter(({ id }) => id !== item.id) })))) select("");
      }}>Delete furniture</button>
    </div>}
    {messages.length > 0 && <ul aria-label="Selected furniture warnings">{messages.map((message) => <li key={message}>{message}</li>)}</ul>}
    <p>Illustrative furniture, with representative dimensions. These objects do not represent commercial products.</p>
  </>;
}
