"use client";

import { memo, useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { rectangle, snapPoint, type Selection } from "../../lib/studio/commands";
import { metres, type Level, type Point } from "../../lib/studio/document";
import { bounds, interpolate, length, projection, roomSchedule, vertexMap } from "../../lib/studio/planar";
import type { StairConnection } from "../../lib/studio/storeys";
import { furnitureFootprint } from "../../lib/studio/furniture";

export type Tool = "select" | "pan" | "rectangle" | "polygon" | "wall" | "door" | "window" | "stair" | "furniture" | "measure" | "delete";
export type ViewBox = { x: number; y: number; width: number; height: number };
export const initialView: ViewBox = { x: -1500, y: -2000, width: 15000, height: 11000 };
export const fitPlan = (level: Level): ViewBox => {
  if (!level.vertices.length) return initialView;
  const box = bounds(level.vertices);
  return { x: box.x - 1300, y: box.y - 1300, width: box.width + 2600, height: box.height + 2600 };
};
export function zoomPlan(view: ViewBox, factor: number, focus = { x: view.x + view.width / 2, y: view.y + view.height / 2 }): ViewBox {
  const scale = Math.max(850 / Math.min(view.width, view.height), Math.min(350_000 / Math.max(view.width, view.height), factor));
  return { x: focus.x - (focus.x - view.x) * scale, y: focus.y - (focus.y - view.y) * scale, width: view.width * scale, height: view.height * scale };
}
const points = (list: Point[]) => list.map(({ x, y }) => `${x},${y}`).join(" ");

export function StairDrawing({ level, stairs }: { level: string; stairs: StairConnection[] }) {
  return stairs.map(({ stair, layout, source }) => layout && <g data-stair={stair.id} key={stair.id} pointerEvents="none" fill="none" stroke="#70191d">
    {layout.footprints.map((polygon, index) => <polygon key={index} points={points(polygon)} strokeWidth="1.6" strokeDasharray={source === level ? undefined : "5 4"} vectorEffect="non-scaling-stroke" />)}
    {source === level && layout.steps.map(({ polygon }, index) => <line key={index} x1={polygon[0].x} y1={polygon[0].y} x2={polygon[1].x} y2={polygon[1].y} strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
  </g>);
}

export const PlanDrawing = memo(function PlanDrawing({ level, selections = [], labelSize = 200, loose = [], furnitureAlerts = [], showDimensions = true, handles = false, interactive = false }: {
  level: Level; selections?: Selection[]; labelSize?: number; loose?: string[]; furnitureAlerts?: string[]; showDimensions?: boolean; handles?: boolean; interactive?: boolean;
}) {
  const vertices = vertexMap(level);
  const selected = (kind: Selection["kind"], id: string) => selections.some((item) => item.kind === kind && item.id === id);
  return <>
    {roomSchedule(level).map((room) => {
      const size = Math.min(labelSize, room.bounds.width / Math.max(5, room.name.length * .58));
      return <g key={room.id} data-room={room.name} data-entity={room.id} data-kind="room">
        <polygon points={points(room.polygon)} fill={selected("room", room.id) ? "#e6c6ba" : "#eee1d2"} fillOpacity=".86" />
        <text x={room.bounds.x + room.bounds.width / 2} y={room.bounds.y + room.bounds.height / 2} fill="#483729" textAnchor="middle" pointerEvents="none" fontSize={size}>
          <tspan>{room.name}</tspan><tspan x={room.bounds.x + room.bounds.width / 2} dy={size * 1.25}>{room.area.toFixed(1)} m²</tspan>
        </text>
      </g>;
    })}
    {level.walls.map((wall) => {
      const a = vertices.get(wall.start)!;
      const b = vertices.get(wall.end)!;
      const run = length(a, b);
      const center = interpolate(a, b, .5);
      const color = selected("wall", wall.id) ? "#70191D" : "#483729";
      return <g key={wall.id} data-entity={wall.id} data-kind="wall" data-wall={wall.id}>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={wall.thickness} />
        {loose.includes(wall.id) && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ad6e4d" strokeWidth="2" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        {interactive && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="17" vectorEffect="non-scaling-stroke" />}
        {showDimensions && <text x={center.x} y={center.y - wall.thickness / 2 - 65} textAnchor="middle" fill={color} fontSize={labelSize * .8} pointerEvents="none"
          paintOrder="stroke" stroke="#fbf7f1" strokeWidth={labelSize / 5}>{metres(run).toFixed(2)} m</text>}
        {level.openings.filter((opening) => opening.wall === wall.id).map((opening) => {
          const from = interpolate(a, b, opening.offset / run);
          const to = interpolate(a, b, (opening.offset + opening.width) / run);
          const isGlazed = opening.type.includes("indow") || opening.type.includes("glazing") || opening.type === "Sliding door";
          const ink = selected("opening", opening.id) ? "#70191D" : isGlazed ? "#496a73" : "#6f5040";
          const hinge = opening.swing === "left" ? from : to;
          const leap = opening.swing === "left" ? to : from;
          const leaf = { x: hinge.x - (leap.y - hinge.y), y: hinge.y + leap.x - hinge.x };
          return <g key={opening.id} data-opening={opening.id} data-entity={opening.id} data-kind="opening">
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={selected("opening", opening.id) ? "#d8a69a" : "#fbf7f1"} strokeWidth={wall.thickness + 1} />
            {isGlazed && <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={ink} strokeWidth="2" vectorEffect="non-scaling-stroke" />}
            {opening.swing !== "none" && <path d={`M ${hinge.x} ${hinge.y} L ${leaf.x} ${leaf.y} A ${opening.width} ${opening.width} 0 0 0 ${leap.x} ${leap.y}`} fill="none" stroke={ink} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />}
            {interactive && <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="transparent" strokeWidth="19" vectorEffect="non-scaling-stroke" />}
          </g>;
        })}
      </g>;
    })}
    {level.furniture.map((item) => {
      const outline = furnitureFootprint(item);
      const active = selected("furniture", item.id);
      const warning = furnitureAlerts.includes(item.id);
      return <g key={item.id} data-kind="furniture" data-entity={item.id} data-furniture={item.catalogueId} data-rotation={item.rotation} data-warning={warning}>
        <polygon points={points(outline)} stroke={warning || active ? "#70191d" : "#483729"} strokeDasharray={warning ? "4 3" : undefined}
          fill={active ? "#dab6a6" : "#d8c5ae"} fillOpacity=".87" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
        <line x1={outline[0].x} y1={outline[0].y} x2={outline[1].x} y2={outline[1].y} stroke="#70191d" strokeWidth="2.2" vectorEffect="non-scaling-stroke" pointerEvents="none" />
        <text x={item.position.x} y={item.position.y} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(labelSize * .78, item.width / 5, item.depth / 3)}
          fill="#483729" pointerEvents="none">{item.catalogueId.replaceAll("-", " ")}</text>
      </g>;
    })}
    {handles && level.vertices.map((vertex) => <circle key={vertex.id} data-kind="vertex" data-entity={vertex.id}
      cx={vertex.x} cy={vertex.y} r={labelSize * .34} fill={selected("vertex", vertex.id) ? "#70191d" : "#fbf7f1"} stroke="#483729" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
  </>;
});

type PlanProps = {
  level: Level; view: ViewBox; setView: (view: ViewBox) => void; tool: Tool; grid: number; snap: boolean; orthogonal: boolean;
  draft: Point[]; setDraft: (points: Point[]) => void; selections: Selection[]; select: (item: Selection | null, multi?: boolean) => void;
  onShape: (points: Point[]) => void; onVertex: (id: string, point: Point) => void; onOpening: (wall: string, center: number) => void;
  onRemove: (item: Selection) => void; onMeasure: (distance: number) => void; loose: string[];
  floors: Level[]; stairs: StairConnection[]; onStairPosition: (position: Point) => void;
  furnitureAlerts: string[]; onFurniturePosition: (position: Point) => void; onFurnitureMove: (id: string, position: Point) => void;
};
type Gesture = { screen: Point; start: Point; view: ViewBox; hit: Selection | null; pan: boolean; multi: boolean; dragged: boolean };

function drawingPoint(svg: SVGSVGElement, screen: Point) {
  const matrix = svg.getScreenCTM();
  if (!matrix) return screen;
  return new DOMPoint(screen.x, screen.y).matrixTransform(matrix.inverse());
}
const midpoint = (a: Point, b: Point) => interpolate(a, b, .5);

export function PlanEditor(props: PlanProps) {
  const { level, view, setView, tool, grid, snap, orthogonal, draft, setDraft, selections, select, onShape, onVertex, onOpening, onRemove, onMeasure,
    loose, floors, stairs, onStairPosition, furnitureAlerts, onFurniturePosition, onFurnitureMove } = props;
  const gridId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const active = useRef<Gesture | null>(null);
  const pinching = useRef<{ distance: number; focus: Point; view: ViewBox; midpoint: Point; units: number } | null>(null);
  const [hover, setHover] = useState<Point | null>(null);
  const [dragOrigin, setDragOrigin] = useState<Point | null>(null);
  const [moveVertex, setMoveVertex] = useState<{ id: string; point: Point } | null>(null);
  const [moveFurniture, setMoveFurniture] = useState<{ id: string; point: Point } | null>(null);
  const [measure, setMeasure] = useState<Point[]>([]);
  const [size, setSize] = useState({ width: 700, height: 430 });
  const labelSize = 11 * Math.max(view.width / size.width, view.height / size.height);

  useEffect(() => {
    const canvas = svgRef.current;
    if (!canvas) return;
    const watcher = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ width, height });
    });
    watcher.observe(canvas);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    const canvas = svgRef.current;
    if (!canvas) return;
    function wheel(event: WheelEvent) {
      if (!(event.ctrlKey || event.altKey)) return;
      event.preventDefault();
      const svg = event.currentTarget as SVGSVGElement;
      setView(zoomPlan(view, event.deltaY > 0 ? 1.16 : .86, drawingPoint(svg, { x: event.clientX, y: event.clientY })));
    }
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => canvas.removeEventListener("wheel", wheel);
  }, [view, setView]);

  function position(event: PointerEvent<SVGSVGElement>, screen: Point, base?: Point) {
    const svg = event.currentTarget;
    const raw = drawingPoint(svg, screen);
    const units = 1 / (svg.getScreenCTM()?.a ?? 1);
    const cursor = snapPoint(level, raw, grid && snap ? grid : 0, Math.min(900, units * 11), snap);
    if (!base || !(orthogonal || event.shiftKey) || tool !== "wall") return cursor;
    return Math.abs(base.x - cursor.x) >= Math.abs(base.y - cursor.y) ? { x: cursor.x, y: base.y } : { x: base.x, y: cursor.y };
  }

  function down(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 && event.button !== 1) return;
    const svg = event.currentTarget;
    const screen = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, screen);
    svg.setPointerCapture(event.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const center = midpoint(a, b);
      pinching.current = { distance: Math.max(1, length(a, b)), focus: drawingPoint(svg, center), midpoint: center, view, units: 1 / (svg.getScreenCTM()?.a ?? 1) };
      active.current = null;
      setMoveVertex(null);
      setMoveFurniture(null);
      setDragOrigin(null);
      return;
    }
    if (pointers.current.size > 2) return;
    const element = (event.target as Element).closest("[data-entity]");
    const hit = element ? { id: element.getAttribute("data-entity")!, kind: element.getAttribute("data-kind") as Selection["kind"] } : null;
    active.current = { screen, start: position(event, screen, draft.at(-1)), view, hit, pan: tool === "pan" || event.button === 1, multi: event.shiftKey, dragged: false };
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const screen = { x: event.clientX, y: event.clientY };
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, screen);
    if (pinching.current && pointers.current.size === 2) {
      const pinch = pinching.current;
      const [a, b] = [...pointers.current.values()];
      const center = midpoint(a, b);
      const scale = pinch.distance / Math.max(1, length(a, b));
      const next = zoomPlan(pinch.view, scale, pinch.focus);
      setView({ ...next, x: next.x - (center.x - pinch.midpoint.x) * pinch.units * scale, y: next.y - (center.y - pinch.midpoint.y) * pinch.units * scale });
      return;
    }
    const gesture = active.current;
    if (gesture && !gesture.dragged && length(gesture.screen, screen) > 5) {
      gesture.dragged = true;
      setDragOrigin(gesture.start);
    }
    if (gesture?.pan) {
      const units = 1 / (event.currentTarget.getScreenCTM()?.a ?? 1);
      setView({ ...gesture.view, x: gesture.view.x - (screen.x - gesture.screen.x) * units, y: gesture.view.y - (screen.y - gesture.screen.y) * units });
      return;
    }
    const cursor = position(event, screen, draft.at(-1) ?? gesture?.start);
    if (tool !== "select" && tool !== "delete") setHover(cursor);
    if (tool === "select" && gesture?.hit?.kind === "vertex" && gesture.dragged) setMoveVertex({ id: gesture.hit.id, point: cursor });
    if (tool === "select" && gesture?.hit?.kind === "furniture" && gesture.dragged) {
      const item = level.furniture.find(({ id }) => id === gesture.hit!.id);
      if (item) setMoveFurniture({ id: item.id, point: { x: item.position.x + cursor.x - gesture.start.x, y: item.position.y + cursor.y - gesture.start.y } });
    }
  }

  function finish(event: PointerEvent<SVGSVGElement>, cancel = false) {
    pointers.current.delete(event.pointerId);
    pinching.current = null;
    const gesture = active.current;
    active.current = null;
    setMoveVertex(null);
    setMoveFurniture(null);
    setDragOrigin(null);
    if (!gesture || gesture.pan || cancel) return;
    const screen = { x: event.clientX, y: event.clientY };
    const cursor = position(event, screen, draft.at(-1) ?? gesture.start);
    const { hit } = gesture;
    if (tool === "stair") onStairPosition(cursor);
    if (tool === "furniture") onFurniturePosition(cursor);
    if (tool === "select") {
      select(hit, gesture.multi);
      if (hit?.kind === "vertex" && gesture.dragged) onVertex(hit.id, cursor);
      if (hit?.kind === "furniture" && gesture.dragged) {
        const item = level.furniture.find(({ id }) => id === hit.id);
        if (item) onFurnitureMove(item.id, { x: item.position.x + cursor.x - gesture.start.x, y: item.position.y + cursor.y - gesture.start.y });
      }
    }
    if (tool === "delete" && hit) onRemove(hit);
    if (tool === "door" || tool === "window") {
      const wallId = hit?.kind === "wall" ? hit.id : hit?.kind === "opening" ? level.openings.find(({ id }) => id === hit.id)?.wall : null;
      const wall = level.walls.find(({ id }) => id === wallId);
      if (!wall) return;
      const vertices = vertexMap(level);
      const a = vertices.get(wall.start)!;
      const b = vertices.get(wall.end)!;
      const raw = drawingPoint(event.currentTarget, screen);
      onOpening(wall.id, projection(a, b, raw) * length(a, b));
    }
    if (tool === "rectangle" || tool === "wall" || tool === "measure") {
      const first = draft[0] ?? (gesture.dragged ? gesture.start : null);
      if (!first) { setDraft([cursor]); return; }
      if (length(first, cursor) < 1) return;
      if (tool === "measure") { setMeasure([first, cursor]); onMeasure(length(first, cursor)); setDraft([]); }
      else onShape(tool === "rectangle" ? rectangle(first, cursor) : [first, cursor]);
    }
    if (tool === "polygon") {
      if (draft.length >= 3 && length(draft[0], cursor) <= Math.max(1, labelSize * .7)) onShape(draft);
      else if (!draft.some((point) => length(point, cursor) < 1)) setDraft([...draft, cursor]);
    }
  }

  const origin = draft[0] ?? dragOrigin;
  const preview = tool === "rectangle" && origin && hover ? rectangle(origin, hover) :
    tool === "wall" && origin && hover ? [origin, hover] : draft.length && hover ? [...draft, hover] : draft;
  const trail = tool === "measure" && !draft.length ? dragOrigin && hover ? [dragOrigin, hover] : measure : preview;
  return <svg ref={svgRef} className="drafting-canvas" role="img" aria-label="Interactive floor plan" aria-describedby="drafting-instructions" tabIndex={0} data-tool={tool}
    viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`} xmlns="http://www.w3.org/2000/svg"
    onPointerDown={down} onPointerMove={move} onPointerUp={finish} onPointerCancel={(event) => finish(event, true)}>
    <defs><pattern id={gridId} width={grid} height={grid} patternUnits="userSpaceOnUse"><path d={`M ${grid} 0 H 0 V ${grid}`} fill="none" stroke="#ddcfc1" strokeWidth="1" vectorEffect="non-scaling-stroke" /></pattern></defs>
    <rect x={view.x} y={view.y} width={view.width} height={view.height} fill="#fbf7f1" />
    {grid > 0 && <rect x={view.x} y={view.y} width={view.width} height={view.height} fill={`url(#${gridId})`} />}
    {floors.map((floor) => {
      const vertices = vertexMap(floor);
      return <g key={floor.id} pointerEvents="none" stroke={floor.elevation < level.elevation ? "#937b60" : "#716178"} strokeDasharray="6 4">
        {floor.walls.map((wall) => {
          const a = vertices.get(wall.start)!;
          const b = vertices.get(wall.end)!;
          return <line key={wall.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />;
        })}
      </g>;
    })}
    <PlanDrawing level={level} selections={selections} labelSize={labelSize} loose={loose} furnitureAlerts={furnitureAlerts} handles={tool === "select" || tool === "delete"} interactive />
    {moveFurniture && level.furniture.filter(({ id }) => id === moveFurniture.id).map((item) => <polygon key={item.id}
      points={points(furnitureFootprint({ ...item, position: moveFurniture.point }))} fill="#dab6a6" fillOpacity=".5" stroke="#70191d"
      strokeWidth="2" strokeDasharray="5 3" vectorEffect="non-scaling-stroke" pointerEvents="none" />)}
    <StairDrawing level={level.id} stairs={stairs} />
    {trail.length > 0 && <polyline points={points(tool === "rectangle" && trail.length === 4 ? [...trail, trail[0]] : trail)} fill="none"
      stroke="#70191d" strokeDasharray="5 3" strokeWidth="2" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
    {tool === "measure" && trail.length === 2 && <text x={(trail[0].x + trail[1].x) / 2} y={(trail[0].y + trail[1].y) / 2 - 100}
      textAnchor="middle" fill="#70191d" fontSize={labelSize} pointerEvents="none">{metres(length(trail[0], trail[1])).toFixed(2)} m</text>}
    {moveVertex && <g pointerEvents="none">{level.walls.filter(({ start, end }) => start === moveVertex.id || end === moveVertex.id).map((wall) => {
      const fixed = level.vertices.find(({ id }) => id === (wall.start === moveVertex.id ? wall.end : wall.start))!;
      return <line key={wall.id} x1={fixed.x} y1={fixed.y} x2={moveVertex.point.x} y2={moveVertex.point.y} stroke="#70191d" strokeWidth="2"
        strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />;
    })}<circle cx={moveVertex.point.x} cy={moveVertex.point.y} r={labelSize * .4} fill="#70191d" /></g>}
  </svg>;
}
