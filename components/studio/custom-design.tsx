"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import dynamic from "next/dynamic";
import { Armchair, DoorOpen, Hand, MousePointer2, PenTool, Ruler, Scan, Square, Trash2, Grid2X2, Minus, Plus, Waypoints, StepForward } from "lucide-react";
import { addOpening, deleteSelection, drawWall, levelDiagnostics, rectangle, setVertices, type Selection } from "../../lib/studio/commands";
import { blankBuilding, date, editLevel, limits, makeId, metres, roomTypes, type BuildingDocument, type Level, type OpeningType, type Point, type RoomType } from "../../lib/studio/document";
import { commit, redo, startHistory, undo } from "../../lib/studio/history";
import { roomSchedule, samePoint } from "../../lib/studio/planar";
import { quickDocument } from "../../lib/studio/presets";
import { addRoom, discoverRooms } from "../../lib/studio/topology";
import { parseDocument, serializeDocument } from "../../lib/studio/validation";
import { appendFloor, buildingStairs, removeFloor } from "../../lib/studio/storeys";
import { furnitureWarnings } from "../../lib/studio/furniture";
import { initialConfig } from "../../lib/house";
import { whatsapp } from "../../lib/site";
import { openProjectDatabase, restoreLocalProject, saveLocalProject } from "../../lib/studio/library";
import { disclaimer, downloadBlob, projectFilename, projectSummary, quoteForProject } from "../../lib/studio/project-summary";
import { Inspector, Numeric } from "./inspector";
import { fitPlan, PlanEditor, zoomPlan, type Tool } from "./plan-editor";
import type { ViewMode } from "./custom-viewport";
import { RoofTools, StairTools, StoreyTools } from "./structure-tools";
import { ProjectLibrary } from "./project-library";
import styles from "./workspace.module.css";

const CustomViewport = dynamic(() => import("./custom-viewport"), { ssr: false, loading: () => <p role="status">Opening 3D preview…</p> });
const FurnitureTools = dynamic(() => import("./furniture-tools"), { ssr: false, loading: () => <p role="status">Opening furniture catalogue…</p> });
const ExportTools = dynamic(() => import("./export-tools"), { ssr: false, loading: () => <p role="status">Preparing plan sheets…</p> });
const viewModes: ViewMode[] = ["Exterior", "Dollhouse", "Roof hidden", "Cutaway", "Top", "Front", "Rear", "Left", "Right", "Exploded"];

const tools = [
  ["select", "Select", MousePointer2, "V"], ["pan", "Pan", Hand, "H"], ["rectangle", "Draw room", Square, "R"], ["polygon", "Polygon room", PenTool, "P"], ["wall", "Draw wall", Waypoints, "W"],
  ["door", "Add door", DoorOpen, "D"], ["window", "Add window", Grid2X2, "G"], ["stair", "Add stairs", StepForward, "S"], ["furniture", "Furniture", Armchair, "F"], ["measure", "Measure", Ruler, "M"], ["delete", "Delete", Trash2, "X"],
] as const;
const instructions: Record<Tool, string> = {
  select: "Select a room, wall or opening. Drag a corner to move its shared walls. Shift-click for multiple objects.",
  pan: "Drag to pan. Use the zoom buttons, Ctrl-wheel, or two fingers to zoom.",
  rectangle: "Drag a rectangle or tap two opposite corners. You can also enter exact coordinates below.",
  polygon: "Tap each corner in order. Tap the first corner again or choose Close polygon to finish.",
  wall: "Drag a segment or tap its two endpoints. Shift constrains a wall to horizontal or vertical.",
  door: "Choose a door type and tap a wall to centre the opening there.", window: "Choose a window type and tap a wall to centre the opening there.",
  measure: "Tap two points or drag between them to measure a distance.", delete: "Tap an object to delete it. Deleting a wall also removes its apertures and affected room labels.",
  stair: "Select the bottom centre of the staircase in plan, or enter its coordinates and destination in Properties.",
  furniture: "Choose an item and pick its centre in the plan, then place it in Properties. In Select mode, drag furniture to move it.",
};
const doorTypes: OpeningType[] = ["Single door", "Double door", "Sliding door", "Garage door"];
const windowTypes: OpeningType[] = ["Window", "Wide window", "Full-height glazing"];

export default function CustomDesign({ initial, restore, active }: { initial: BuildingDocument; restore: boolean; active: boolean }) {
  const [history, setHistory] = useState(() => startHistory(initial));
  const [activeFloor, setActiveFloor] = useState(initial.levels[0].id);
  const [tool, setTool] = useState<Tool>("select");
  const [draft, setDraft] = useState<Point[]>([]);
  const [selections, setSelections] = useState<Selection[]>([]);
  const [view, setView] = useState(() => fitPlan(initial.levels[0]));
  const [grid, setGrid] = useState(250);
  const [snap, setSnap] = useState(true);
  const [orthogonal, setOrthogonal] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [display, setDisplay] = useState<"plan" | "3d" | "split">("plan");
  const [camera, setCamera] = useState<ViewMode>("Exterior");
  const [spread, setSpread] = useState(1.2);
  const [shadows, setShadows] = useState(false);
  const [reference, setReference] = useState(false);
  const [stairPosition, setStairPosition] = useState<Point | null>(null);
  const [furniturePosition, setFurniturePosition] = useState<Point | null>(null);
  const [roomType, setRoomType] = useState<RoomType>("Custom room");
  const [wallType, setWallType] = useState<"interior" | "exterior">("exterior");
  const [door, setDoor] = useState<OpeningType>("Single door");
  const [windowType, setWindowType] = useState<OpeningType>("Window");
  const [message, setMessage] = useState({ text: "", error: false });
  const [db, setDb] = useState<IDBDatabase | null>(null);
  const [storage, setStorage] = useState("Opening local storage…");
  const [showLibrary, setShowLibrary] = useState(false);
  const [showExports, setShowExports] = useState(false);
  const [showQuotation, setShowQuotation] = useState(false);
  const [quoteDraft, setQuoteDraft] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const touched = useRef(false);
  const captureRef = useRef<(() => Promise<Blob>) | null>(null);
  const document = history.present;
  const level = document.levels.find(({ id }) => id === activeFloor) ?? document.levels[0];
  const floors = useMemo(() => [...document.levels].sort((a, b) => a.elevation - b.elevation), [document.levels]);
  const stairs = useMemo(() => buildingStairs({ levels: document.levels }), [document.levels]);
  const furnitureAlerts = useMemo(() => furnitureWarnings(level), [level]);
  const selection = selections.at(-1);
  const selectedFurniture = selection?.kind === "furniture" ? selection.id : undefined;
  const floorIndex = floors.indexOf(level);
  const floorOverlap = floors.some((floor, index) => {
    const above = floors[index + 1];
    return above && above.elevation - above.slab < floor.elevation + Math.max(floor.ceiling, ...floor.walls.map(({ height }) => height));
  });
  const diagnostics = useMemo(() => levelDiagnostics(level), [level]);
  const schedule = useMemo(() => roomSchedule(level), [level]);
  const area = schedule.reduce((sum, item) => sum + item.area, 0);
  const summary = useMemo(() => projectSummary(document), [document]);

  useEffect(() => {
    let live = true;
    let opened: IDBDatabase | null = null;
    void (async () => {
      try {
        const database = await openProjectDatabase();
        if (!live) { database.close(); return; }
        opened = database;
        const last = restore ? await restoreLocalProject(database) : null;
        if (!live) return;
        if (last && !touched.current) {
          setHistory(startHistory(last)); setActiveFloor(last.levels[0].id); setView(fitPlan(last.levels[0]));
          setMessage({ text: "Local working session restored.", error: false });
        }
        setDb(database);
      } catch { if (live) setStorage("Local storage is unavailable. Your current design is in memory; export a project file to keep it."); }
    })();
    return () => { live = false; opened?.close(); };
  }, [restore]);

  useEffect(() => {
    if (!db) return;
    let live = true;
    saveLocalProject(db, document).then(() => { if (live) setStorage("Autosaved on this device."); }, () => {
      if (live) setStorage("Autosave failed. Your current design is in memory; export a project file to keep it.");
    });
    return () => { live = false; };
  }, [db, document]);

  function announce(text: string, error = false) { setMessage({ text, error }); }
  function apply(text: string, operation: (document: BuildingDocument) => BuildingDocument) {
    try { setHistory(commit(history, operation)); touched.current = true; setQuoteDraft(null); announce(text); return true; }
    catch (error) { announce(error instanceof Error ? error.message : "This edit could not be applied.", true); return false; }
  }
  function change(text: string, operation: (level: Level) => Level) {
    return apply(text, (document) => {
      const next = editLevel(document, level.id, operation);
      const rooms = new Set(next.levels.find(({ id }) => id === level.id)!.rooms.map(({ id }) => id));
      return { ...next, roofs: next.roofs.filter((roof) => roof.level !== level.id || !roof.room || rooms.has(roof.room)) };
    });
  }
  function select(selection: Selection | null, multi = false) {
    setSelections((previous) => {
      if (!selection) return [];
      if (!multi) return [selection];
      return previous.some(({ id }) => id === selection.id) ? previous.filter(({ id }) => id !== selection.id) : [...previous, selection];
    });
  }
  function activate(next: Tool) {
    setTool(next); setDraft([]); setStairPosition(null); setFurniturePosition(null);
    if (next === "furniture") setSelections([]);
  }
  function goToLevel(next: Level) {
    setActiveFloor(next.id); setView(fitPlan(next)); setSelections([]); setDraft([]); setStairPosition(null); setFurniturePosition(null);
  }
  function remove(...items: Selection[]) {
    if (items.length && change("Selection deleted.", (current) => items.reduce(deleteSelection, current))) setSelections([]);
  }
  function travel(forward: boolean) {
    if (!(forward ? history.future : history.past).length) return;
    setHistory(forward ? redo(history) : undo(history)); setSelections([]); setDraft([]);
    setQuoteDraft(null);
    announce(forward ? "Edit redone." : "Edit undone.");
  }
  function replace(next: BuildingDocument) {
    touched.current = true; setQuoteDraft(null);
    setHistory(startHistory(next)); setActiveFloor(next.levels[0].id); setView(fitPlan(next.levels[0])); setSelections([]); activate("select");
  }
  function discardOkay() {
    return (!history.past.length && !document.levels.some((floor) => floor.walls.length)) || window.confirm("Replace the current workspace? Export a project file first if you want to keep a portable copy.");
  }
  function openSample() {
    if (!discardOkay()) return;
    replace(quickDocument(initialConfig, makeId(), date())); announce("Three-bedroom template opened.");
  }
  async function saveProject() {
    if (!db) { announce("Local storage is unavailable. Download a project file to keep your design.", true); return; }
    try { await saveLocalProject(db, document); setStorage("Saved on this device."); announce("Project saved locally."); }
    catch { setStorage("Save failed. Your current design is in memory; export a project file to keep it."); }
  }
  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const selected = input.files?.[0];
    input.value = "";
    if (!selected) return;
    try {
      if (selected.size > limits.fileBytes) throw new Error("This project file is larger than 2 MB.");
      const next = parseDocument(await selected.text());
      if (!discardOkay()) return;
      replace(next); announce("Project imported.");
    } catch (error) { announce(error instanceof Error ? error.message : "Could not read the project file.", true); }
  }
  function place(points: Point[], enteredName?: string) {
    if (tool === "wall") {
      if (change("Wall added.", (current) => drawWall(current, points[0], points[1], wallType))) setDraft([]);
      return;
    }
    const name = enteredName?.trim() || (roomType === "Custom room" ? `Room ${level.rooms.length + 1}` : roomType);
    if (change(`${name} added.`, (current) => addRoom(current, points, name, roomType))) setDraft([]);
  }
  function numericDrawing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("roomName") ?? "");
    if (tool === "polygon") {
      const coordinates = String(fields.get("polygon")).trim().split(/[\n;]/).map((line) => line.trim());
      if (coordinates.length > limits.vertices || coordinates.some((line) => !/^-?\d+\s*,\s*-?\d+$/.test(line))) {
        announce("Enter one pair of integer coordinates per line: X, Y.", true); return;
      }
      place(coordinates.map((line) => { const [x, y] = line.split(",").map(Number); return { x, y }; }), name);
      return;
    }
    const a = { x: Number(fields.get("x")), y: Number(fields.get("y")) };
    const b = tool === "rectangle" ? { x: a.x + Number(fields.get("endX")), y: a.y + Number(fields.get("endY")) } :
      { x: Number(fields.get("endX")), y: Number(fields.get("endY")) };
    place(tool === "rectangle" ? rectangle(a, b) : [a, b], name);
  }
  function opening(wall: string, center: number) {
    change("Opening added.", (current) => addOpening(current, wall, tool === "door" ? door : windowType, center));
  }
  function shortcuts(event: KeyboardEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("input, select, textarea, button, a, summary")) return;
    const key = event.key.toLowerCase();
    if (key === "escape") { setDraft([]); setSelections([]); setExpanded(false); return; }
    if ((event.ctrlKey || event.metaKey) && key === "z") { event.preventDefault(); travel(event.shiftKey); return; }
    if ((event.ctrlKey || event.metaKey) && key === "y") { event.preventDefault(); travel(true); return; }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const match = tools.find(([, , , letter]) => key === letter.toLowerCase());
    if (match) { event.preventDefault(); activate(match[0]); }
    if (key === "delete" || key === "backspace") { event.preventDefault(); remove(...selections); }
    if (key === "enter" && tool === "polygon" && draft.length >= 3) { event.preventDefault(); place(draft); }
    if (key === "home") { event.preventDefault(); setView(fitPlan(level)); }
    if (["=", "+", "-"].includes(key)) { event.preventDefault(); setView(zoomPlan(view, key === "-" ? 1.25 : .8)); }
    if (key.startsWith("arrow")) {
      event.preventDefault(); const step = view.width / 14;
      setView({ ...view, x: view.x + (key === "arrowleft" ? -step : key === "arrowright" ? step : 0), y: view.y + (key === "arrowup" ? -step : key === "arrowdown" ? step : 0) });
    }
  }
  const drawing = tool === "rectangle" || tool === "polygon" || tool === "wall";
  const placingOpening = tool === "door" || tool === "window";

  return <section className={`${styles.workspace} ${expanded ? styles.expanded : ""}`} aria-label="Custom Design workspace" onKeyDown={shortcuts}>
    <div className="drafting-heading"><div><p>Custom Design</p><h2>{document.name}</h2></div>
      <button onClick={() => setExpanded(!expanded)} aria-pressed={expanded}>{expanded ? "Return to studio width" : "Expand workspace"}</button></div>
    <div className="drafting-toolbar" role="group" aria-label="Project actions">
      <button onClick={() => { if (discardOkay()) { replace(blankBuilding()); announce("Blank design opened."); } }}>New design</button>
      <button onClick={openSample}>Open template</button>
      <button disabled={!db} onClick={() => void saveProject()}>Save project</button>
      <button disabled={!db} aria-expanded={showLibrary} onClick={() => setShowLibrary(!showLibrary)}>Open projects</button>
      <button onClick={() => file.current?.click()}>Import project</button>
      <button onClick={() => {
        const blob = new Blob([serializeDocument(document)], { type: "application/json" });
        if (blob.size > limits.fileBytes) { announce("This project exceeds the portable file limit of 2 MB. Reduce its entity count before exporting.", true); return; }
        downloadBlob(blob, `${projectFilename(document.name)}.phelembe.json`); announce("Project file downloaded.");
      }}>Export project</button>
      <button aria-expanded={showExports} onClick={() => setShowExports(!showExports)}>Plans and design pack</button>
      <input type="file" ref={file} hidden accept=".json,application/json" onChange={importFile} />
      <button disabled={!history.past.length} onClick={() => travel(false)}>Undo</button>
      <button disabled={!history.future.length} onClick={() => travel(true)}>Redo</button>
    </div>
    <p className="drafting-message" role="status">{storage}</p>
    {showLibrary && db && <ProjectLibrary db={db} current={document.id} open={(next) => {
      replace(next); setShowLibrary(false); announce("Saved project opened.");
    }} deleted={(id) => { if (id === document.id) replace(blankBuilding()); }} />}
    <details className="drafting-schedule">
      <summary>Project name and notes</summary>
      <form className="drafting-form-wrap" key={`${document.id}/${document.name}/${document.notes}`} onSubmit={(event) => {
        event.preventDefault(); const fields = new FormData(event.currentTarget);
        apply("Project details updated.", (previous) => ({ ...previous, name: String(fields.get("name")).trim(), notes: String(fields.get("notes")) }));
      }}>
        <label>Project name<input name="name" required maxLength={120} defaultValue={document.name} /></label>
        <label>Customer notes<textarea name="notes" rows={3} maxLength={4000} defaultValue={document.notes} /></label>
        <button>Apply project details</button>
      </form>
    </details>
    {showExports && <ExportTools key={document.id} design={document} active={level.id} stairs={stairs} spread={spread} captureRef={captureRef} />}
    <div className="drafting-layout">
      <details className="drafting-tools" open>
        <summary>Drawing tools</summary>
        <div role="group" aria-label="Drawing tools">{tools.map(([id, label, Icon, key]) => <button key={id} onClick={() => activate(id)} aria-pressed={tool === id} title={`${label} (${key})`}>
          <Icon size={16} aria-hidden="true" /> {label}</button>)}</div>
      </details>
      <div className="drafting-main">
        <div className="drafting-toolbar" role="group" aria-label="Custom view">
          <button aria-pressed={display === "plan"} onClick={() => setDisplay("plan")}>Plan</button>
          <button aria-pressed={display === "3d"} onClick={() => setDisplay("3d")}>3D preview</button>
          <button aria-pressed={display === "split"} onClick={() => setDisplay("split")}>Split view</button>
          {document.levels.length > 1 && <label>Floor <select aria-label="Floor" value={level.id} onChange={(event) => {
            const next = document.levels.find(({ id }) => id === event.target.value)!;
            goToLevel(next);
          }}>{floors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>}
        </div>
        {display !== "plan" && <div className="drafting-toolbar" role="group" aria-label="3D controls">
          <label>Viewpoint <select value={camera} onChange={(event) => setCamera(event.target.value as ViewMode)}>{viewModes.map((mode) => <option key={mode}>{mode}</option>)}</select></label>
          <label>Light <select value={document.settings.lighting} onChange={(event) => {
            const lighting = event.target.value as BuildingDocument["settings"]["lighting"];
            apply("Lighting changed.", (previous) => ({ ...previous, settings: { lighting } }));
          }}><option>Day</option><option>Evening</option><option>Night</option></select></label>
          <label className="drafting-toggle"><input type="checkbox" checked={shadows} onChange={(event) => setShadows(event.target.checked)} /> Shadows</label>
          {camera === "Exploded" && <label>Layer spacing<input value={spread} type="range" min={0} max={3.5} step={.1} onChange={(event) => setSpread(Number(event.target.value))} /></label>}
          {!document.roofs.some((roof) => roof.level === level.id) && diagnostics.footprint > 0 && <button onClick={() => apply("Flat roof added.", (previous) => ({ ...previous,
            roofs: [...previous.roofs, { id: makeId(), level: level.id, type: "Flat", pitch: 0, overhang: 300, material: "roof-tiles" }],
          }))}>Add flat roof</button>}
        </div>}
        {display !== "3d" && <div className="drafting-toolbar" role="group" aria-label="Plan view controls">
          <button aria-label="Zoom plan in" onClick={() => setView(zoomPlan(view, .8))}><Plus size={17} aria-hidden /></button>
          <button aria-label="Zoom plan out" onClick={() => setView(zoomPlan(view, 1.25))}><Minus size={17} aria-hidden /></button>
          <button onClick={() => setView(fitPlan(level))}><Scan size={16} aria-hidden /> Fit plan</button>
          <label>Grid <select value={grid} onChange={(event) => setGrid(Number(event.target.value))}>
            <option value={0}>Off</option>{[100, 250, 500, 1000].map((size) => <option key={size} value={size}>{size} mm</option>)}
          </select></label>
          <label className="drafting-toggle"><input type="checkbox" checked={snap} onChange={(event) => setSnap(event.target.checked)} /> Snap</label>
          {tool === "wall" && <label className="drafting-toggle"><input type="checkbox" checked={orthogonal} onChange={(event) => setOrthogonal(event.target.checked)} /> Orthogonal</label>}
        </div>}
        <div className="drafting-visuals" data-split={display === "split"}>
        {display !== "3d" && <PlanEditor level={level} view={view} setView={setView} tool={tool} grid={grid} snap={snap} orthogonal={orthogonal} draft={draft} setDraft={setDraft}
          selections={selections} select={select} onShape={place} onOpening={opening} onRemove={remove} loose={diagnostics.loose.map(({ id }) => id)}
          stairs={stairs.filter(({ source, destination }) => source === level.id || destination === level.id)}
          floors={reference ? [floors[floorIndex - 1], floors[floorIndex + 1]].filter(Boolean) : []} onStairPosition={setStairPosition}
          furnitureAlerts={furnitureAlerts.map(({ id }) => id)} onFurniturePosition={setFurniturePosition}
          onFurnitureMove={(id, position) => change("Furniture moved.", (current) => ({ ...current, furniture: current.furniture.map((item) => item.id === id ? { ...item, position } : item) }))}
          onVertex={(id, point) => { if (!samePoint(level.vertices.find((vertex) => vertex.id === id)!, point)) change("Shared vertex moved.", (current) => setVertices(current, new Map([[id, point]]))); }}
          onMeasure={(distance) => announce(`Measured distance: ${metres(distance).toFixed(2)} m.`)} />}
        {active && display !== "plan" && <CustomViewport design={document} mode={camera} floor={level.id} spread={spread} shadows={shadows} stairs={stairs} captureRef={captureRef} />}
        </div>
        {display !== "3d" && <p id="drafting-instructions">{instructions[tool]}</p>}
        {display !== "3d" && draft.length > 0 && <div className="drafting-toolbar">
          {tool === "polygon" && <button disabled={draft.length < 3} onClick={() => place(draft)}>Close polygon</button>}
          <button onClick={() => setDraft([])}>Cancel drawing</button>
        </div>}
      </div>
      <details className="drafting-property" open>
        <summary>Properties</summary>
        <div className="drafting-form-wrap">
          {drawing && <>
            {tool === "wall" ? <label>New wall type<select value={wallType} onChange={(event) => setWallType(event.target.value as typeof wallType)}>
              <option value="exterior">Exterior</option><option value="interior">Interior</option></select></label> :
              <label>New room type<select value={roomType} onChange={(event) => setRoomType(event.target.value as RoomType)}>{roomTypes.map((type) => <option key={type}>{type}</option>)}</select></label>}
            <form key={tool} onSubmit={numericDrawing}>
              {tool !== "wall" && <label>New room name<input name="roomName" maxLength={80} placeholder="Optional" /></label>}
              {tool === "polygon" ? <label>Corners (X, Y in mm)<textarea name="polygon" maxLength={10000} rows={4} required placeholder={"0, 0\n4000, 0\n4000, 3000\n0, 3000"} /></label> :
                <div className="drafting-fields">
                  <Numeric name="x" label="Start X (mm)" value={0} /><Numeric name="y" label="Start Y (mm)" value={0} />
                  <Numeric name="endX" label={tool === "wall" ? "End X (mm)" : "Room width (mm)"} value={4000} />
                  <Numeric name="endY" label={tool === "wall" ? "End Y (mm)" : "Room depth (mm)"} value={tool === "wall" ? 0 : 3500} />
                </div>}
              <button>{tool === "wall" ? "Create wall by coordinates" : "Create room by coordinates"}</button>
            </form>
          </>}
          {placingOpening && <form key={tool} onSubmit={(event) => {
            event.preventDefault(); const fields = new FormData(event.currentTarget);
            opening(String(fields.get("wall")), Number(fields.get("center")));
          }}>
            <label>New opening type<select value={tool === "door" ? door : windowType} onChange={(event) => (tool === "door" ? setDoor : setWindowType)(event.target.value as OpeningType)}>
              {(tool === "door" ? doorTypes : windowTypes).map((type) => <option key={type}>{type}</option>)}</select></label>
            <label>Attach to wall<select name="wall" required defaultValue=""><option value="">Choose wall</option>{level.walls.map((wall, index) => <option key={wall.id} value={wall.id}>Wall {index + 1}</option>)}</select></label>
            <Numeric name="center" label="Centre from wall start (mm)" min={0} value={1500} />
            <button>Place opening by offset</button>
          </form>}
          {tool === "stair" && <StairTools key={level.id} level={level} floors={floors} connections={stairs} position={stairPosition} change={change} />}
          {!drawing && !placingOpening && tool !== "stair" && tool !== "furniture" && <Inspector level={level} materials={document.materials} selections={selections} select={select} change={change} remove={remove} />}
          {(tool === "furniture" || tool === "select" && selectedFurniture) && <FurnitureTools key={level.id} level={level} document={document} selected={selectedFurniture}
            position={furniturePosition} apply={apply} select={(id) => {
              activate("select"); select(id ? { kind: "furniture", id } : null);
            }} messages={furnitureAlerts.find(({ id }) => id === selectedFurniture)?.messages ?? []} />}
        </div>
      </details>
    </div>
    <div className="drafting-status" aria-label="Draft status">
      <span>{level.name}</span><span>Zoom: {Math.round(15000 / view.width * 100)}%</span><span>Grid: {grid ? `${grid} mm` : "off"}</span>
      <span>Floor area: {area.toFixed(2)} m²</span><span>Total room area: {summary.area.toFixed(2)} m²</span><span>Footprint: {diagnostics.footprint.toFixed(2)} m²</span>
      <span>{diagnostics.messages.length ? diagnostics.messages.join(" · ") : level.walls.length ? "Geometry valid" : "Blank plan"}</span>
      {floorOverlap && <span>Floor elevations or slabs overlap.</span>}
      {stairs.filter(({ issue }) => issue).map(({ stair, issue }) => <span key={stair.id}>{issue}</span>)}
      {furnitureAlerts.length > 0 && <span>{furnitureAlerts.length} furniture item{furnitureAlerts.length === 1 ? "" : "s"} with placement warnings</span>}
    </div>
    <p className="drafting-message" role={message.error ? "alert" : "status"}>{message.text}</p>
    <StoreyTools level={level} document={document} reference={reference} setReference={setReference} update={(next) => change("Floor updated.", () => next)}
      add={(duplicate) => {
        const next = appendFloor(document, duplicate ? level : undefined);
        if (apply(duplicate ? "Floor duplicated." : "Floor added.", () => next)) goToLevel(next.levels.at(-1)!);
      }} remove={() => {
        if (!window.confirm(`Delete ${level.name}, its roof sections and connected stairs?`)) return;
        if (apply("Floor deleted.", (previous) => removeFloor(previous, level.id))) goToLevel(floors[floorIndex === 0 ? 1 : floorIndex - 1]);
      }} />
    <RoofTools key={level.id} document={document} level={level} change={apply} />
    {schedule.length > 0 && <details className="drafting-schedule"><summary>Room schedule ({schedule.length})</summary>
      <ul>{schedule.map((room) => <li key={room.id}><span>{room.name}</span><span>{room.area.toFixed(2)} m²</span></li>)}</ul>
      <p>Areas use wall centre lines.</p></details>}
    <details className="drafting-schedule" onToggle={(event) => setShowQuotation(event.currentTarget.open)}><summary>Quotation summary</summary>
      <p>{summary.floors.length} storeys · {summary.beds} bedrooms · {summary.baths} bathrooms · {summary.rooms} rooms · {summary.area.toFixed(2)} m²</p>
      {showQuotation && <div className="drafting-form-wrap drafting-quote">
        <label>Review WhatsApp quotation message<textarea rows={8} maxLength={5200} value={quoteDraft ?? quoteForProject(document)} onChange={(event) => setQuoteDraft(event.target.value)} /></label>
        <p>Download the design pack first, then manually attach the PDF or project file in WhatsApp. Opening WhatsApp only carries the message text.</p>
        <div className="actions"><button onClick={() => setShowExports(true)}>Show design pack downloads</button>
          <a className="button whatsapp" href={whatsapp(quoteDraft ?? quoteForProject(document))} target="_blank" rel="noopener noreferrer">Open WhatsApp quotation</a></div>
      </div>}
    </details>
    {diagnostics.messages.includes("Unlabelled enclosed spaces") && <button type="button" onClick={() => change("Enclosed rooms detected.", (current) => discoverRooms(current))}>Detect enclosed rooms</button>}
    <p className="studio-disclaimer">{disclaimer}</p>
  </section>;
}
