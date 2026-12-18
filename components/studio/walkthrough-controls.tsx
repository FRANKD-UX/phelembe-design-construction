"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { BuildingDocument } from "../../lib/studio/document";
import type { StairConnection } from "../../lib/studio/storeys";
import { createWalkthrough, type WalkPose } from "../../lib/studio/walkthrough";

const movements = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0] } as const;
type MoveKey = keyof typeof movements;
const keyAliases: Record<string, MoveKey> = { w: "w", s: "s", a: "a", d: "d", arrowup: "w", arrowdown: "s", arrowleft: "a", arrowright: "d" };
const initialYaw = Math.PI / 2;

type Props = {
  canvas: RefObject<HTMLCanvasElement | null>; levels: BuildingDocument["levels"]; floor: string; stairs: StairConnection[];
  display: (pose: WalkPose, yaw: number, pitch: number, eye: number) => void; onExit: (notice?: string) => void;
};

export default function WalkthroughControls({ canvas: canvasRef, levels, floor, stairs, display, onExit }: Props) {
  const navigation = useMemo(() => createWalkthrough({ levels }, stairs), [levels, stairs]);
  const [speed, setSpeed] = useState(1.8);
  const [height, setHeight] = useState(1600);
  const live = useRef({ speed, height, display, onExit });
  const actions = useRef<{ start: (key: MoveKey) => void; stop: (key: MoveKey) => void; tap: (key: MoveKey) => void;
    turn: (angle: number) => void; reset: () => void } | null>(null);

  useEffect(() => { live.current = { speed, height, display, onExit }; }, [speed, height, display, onExit]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let pose = navigation.spawn(floor, live.current.height);
    if (!pose) { live.current.onExit("No accessible interior on this floor. Draw an enclosed room with space to stand."); return; }
    let yaw = initialYaw;
    let pitch = 0;
    let frame = 0;
    let previous = 0;
    let look: { id: number; x: number; y: number } | null = null;
    const pressed = new Set<MoveKey>();
    const motionOff = window.matchMedia("(prefers-reduced-motion: reduce)");
    const paint = () => { if (pose) live.current.display(pose, yaw, pitch, live.current.height); };
    function travel(side: number, forward: number, distance: number) {
      if (!pose) return;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const scale = distance / Math.max(1, Math.hypot(side, forward));
      pose = navigation.move(pose, (forward * sin - side * cos) * scale, (forward * cos + side * sin) * scale, live.current.height);
      paint();
    }
    function tick(now: number) {
      frame = 0;
      const elapsed = previous ? Math.min(50, now - previous) : 16;
      previous = now;
      if (!pressed.size) { previous = 0; return; }
      let side = 0, forward = 0;
      for (const key of pressed) { side += movements[key][0]; forward += movements[key][1]; }
      travel(side, forward, live.current.speed * elapsed);
      frame = requestAnimationFrame(tick);
    }
    function tap(code: MoveKey) {
      const [side, forward] = movements[code];
      travel(side, forward, live.current.speed * 135);
    }
    function start(code: MoveKey) {
      if (motionOff.matches) { tap(code); return; }
      if (!pressed.has(code)) tap(code);
      pressed.add(code);
      if (!frame) frame = requestAnimationFrame(tick);
    }
    function stop(code: MoveKey) { pressed.delete(code); }
    function turn(angle: number) { yaw += angle; paint(); }
    function reset() {
      const next = navigation.spawn(floor, live.current.height);
      if (!next) { live.current.onExit("The selected eye height does not fit in a clear interior on this floor."); return; }
      pose = next; yaw = initialYaw; pitch = 0; paint();
    }
    actions.current = { start, stop, tap, turn, reset };
    function keydown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if (key === "escape") { event.preventDefault(); event.stopPropagation(); live.current.onExit(); return; }
      const code = keyAliases[key];
      if (!code && !["q", "e", "home"].includes(key)) return;
      event.preventDefault(); event.stopPropagation();
      if (code) { if (!event.repeat || motionOff.matches) start(code); }
      else if (key === "home") reset();
      else turn(key === "q" ? .15 : -.15);
    }
    function keyup(event: KeyboardEvent) { const code = keyAliases[event.key.toLowerCase()]; if (code) stop(code); }
    function blur() { pressed.clear(); }
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || look) return;
      canvas.focus({ preventScroll: true }); canvas.setPointerCapture(event.pointerId);
      look = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    function pointermove(event: PointerEvent) {
      if (look?.id !== event.pointerId) return;
      yaw -= (event.clientX - look.x) * .005;
      pitch = Math.max(-1.3, Math.min(1.3, pitch - (event.clientY - look.y) * .005));
      look = { id: event.pointerId, x: event.clientX, y: event.clientY };
      paint();
    }
    function up(event: PointerEvent) { if (look?.id === event.pointerId) look = null; }
    canvas.addEventListener("keydown", keydown);
    canvas.addEventListener("keyup", keyup);
    canvas.addEventListener("blur", blur);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", pointermove);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    window.addEventListener("blur", blur);
    canvas.focus({ preventScroll: true }); paint();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      canvas.removeEventListener("keydown", keydown);
      canvas.removeEventListener("keyup", keyup);
      canvas.removeEventListener("blur", blur);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", pointermove);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      window.removeEventListener("blur", blur);
      actions.current = null;
    };
  }, [canvasRef, floor, navigation]);

  return <div className="drafting-walk">
    <p id="walk-help">WASD or arrows to move, Q/E to turn, drag to look around, Escape to exit. On touch, use the movement buttons and drag to look.</p>
    <div className="drafting-toolbar" aria-label="Walkthrough controls" role="group">
      {([['w', 'Forward'], ['s', 'Back'], ['a', 'Step left'], ['d', 'Step right']] as const).map(([key, label]) => <button key={key}
        onPointerDown={(event) => { if (event.button === 0) { event.currentTarget.setPointerCapture(event.pointerId); actions.current?.start(key); } }}
        onPointerUp={() => actions.current?.stop(key)} onPointerCancel={() => actions.current?.stop(key)} onLostPointerCapture={() => actions.current?.stop(key)}
        onClick={(event) => { if (!event.detail) actions.current?.tap(key); }} type="button">{label}</button>)}
      <button type="button" onClick={() => actions.current?.turn(.25)}>Turn left</button><button type="button" onClick={() => actions.current?.turn(-.25)}>Turn right</button>
      <button type="button" onClick={() => actions.current?.reset()}>Reset walkthrough</button>
      <label>Walk speed <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}><option value={.8}>0.8 m/s</option><option value={1.8}>1.8 m/s</option><option value={3.4}>3.4 m/s</option></select></label>
      <label>Eye height <select value={height} onChange={(event) => {
        setHeight(Number(event.target.value));
        live.current.height = Number(event.target.value);
        actions.current?.reset();
      }}><option value={1200}>1.2 m</option><option value={1450}>1.45 m</option><option value={1600}>1.6 m</option><option value={1800}>1.8 m</option></select></label>
    </div>
  </div>;
}
