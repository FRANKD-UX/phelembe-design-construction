"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import dynamic from "next/dynamic";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { metres, type BuildingDocument, type Level, type Roof } from "../../lib/studio/document";
import { levelMesh, roofMesh, type MeshPart } from "../../lib/studio/mesh";
import type { StairConnection } from "../../lib/studio/storeys";
import type { WalkPose } from "../../lib/studio/walkthrough";

const WalkthroughControls = dynamic(() => import("./walkthrough-controls"), { ssr: false, loading: () => <p role="status">Preparing first-person controls…</p> });

export const viewModes = ["Exterior", "Dollhouse", "Roof hidden", "Cutaway", "Top", "Front", "Rear", "Left", "Right", "Exploded"] as const;
export type ViewMode = typeof viewModes[number];
type View = { mode: ViewMode; floor: string; spread: number; shadows: boolean };
type CachedLevel = { level: Level; foundation: boolean; stairKey: string; group: T.Group };
type CachedRoof = { roof: Roof; level: Level; sectional: boolean; group: T.Group; note?: string };

function viewport(canvas: HTMLCanvasElement, onLost: () => void) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  const idleDpr = Math.min(window.devicePixelRatio, navigator.hardwareConcurrency <= 4 ? 1.25 : 1.6);
  const debugRenderer = context.getExtension("WEBGL_debug_renderer_info");
  const softwareRenderer = debugRenderer && /swiftshader|llvmpipe|software raster/i.test(String(context.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL)));
  const orbitDpr = Math.min(idleDpr, softwareRenderer ? .58 : .8);
  renderer.setPixelRatio(idleDpr);
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const building = new T.Group();
  scene.add(building);
  const perspective = new T.PerspectiveCamera(41, 1, .02, 900);
  const orthographic = new T.OrthographicCamera(-5, 5, 5, -5, .02, 900);
  let camera: T.PerspectiveCamera | T.OrthographicCamera = perspective;
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = .3;
  controls.maxDistance = 700;
  controls.maxPolarAngle = Math.PI * .98;
  controls.enableDamping = false;
  const daylight = new T.HemisphereLight("#fff4e5", "#8d7860", 2.3);
  const sun = new T.DirectionalLight("#fff0d8", 2.8);
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -.0007;
  const fill = new T.PointLight("#ffd6b0", 16, 25);
  const walkLight = new T.PointLight("#ffe8ce", 6, 10);
  walkLight.visible = false;
  scene.add(daylight, sun, sun.target, fill, walkLight);
  const materials = new Map<string, T.MeshStandardMaterial>();
  const levels = new Map<string, CachedLevel>();
  const roofs = new Map<string, CachedRoof>();
  let palette: BuildingDocument["materials"] | null = null;
  let previousView: ViewMode | undefined;
  let extent = new T.Box3();
  let frame = 0;
  let renders = 0;
  let walking = false;
  let interacting = false;
  let wantsShadows = false;
  let orthoHeight = 5;
  let layout = { width: 1, height: 1 };
  const cutting = new T.Plane(new T.Vector3(0, -1, 0), 1.4);

  function redraw() {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
      canvas.dataset.renderCount = String(++renders);
    });
  }
  function projection() {
    const aspect = layout.width / layout.height;
    perspective.aspect = aspect;
    perspective.updateProjectionMatrix();
    orthographic.top = orthoHeight;
    orthographic.bottom = -orthoHeight;
    orthographic.left = -orthoHeight * aspect;
    orthographic.right = orthoHeight * aspect;
    orthographic.updateProjectionMatrix();
  }
  function size(width: number, height: number) {
    layout = { width, height };
    renderer.setSize(width, height, false);
    projection();
  }
  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const first = layout.width === 1;
    size(width, height);
    if (first && previousView) fit();
    else redraw();
  });
  function lowerQuality() {
    if (interacting) return;
    interacting = true;
    renderer.setPixelRatio(orbitDpr);
    renderer.shadowMap.enabled = false;
    redraw();
  }
  function restoreQuality() {
    if (!interacting) return;
    interacting = false;
    renderer.setPixelRatio(idleDpr);
    renderer.shadowMap.enabled = wantsShadows;
    redraw();
  }
  resize.observe(canvas);
  controls.addEventListener("change", redraw);
  controls.addEventListener("start", lowerQuality);
  controls.addEventListener("end", restoreQuality);
  canvas.addEventListener("webglcontextlost", onLost);

  function release(group: T.Group) {
    group.traverse((object) => { if (object instanceof T.Mesh) object.geometry.dispose(); });
    group.removeFromParent();
  }
  function groupOf(parts: MeshPart[]) {
    const group = new T.Group();
    for (const part of parts) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(part.positions, 3));
      geometry.computeVertexNormals(); geometry.computeBoundingBox();
      geometry.boundingSphere = geometry.boundingBox!.getBoundingSphere(new T.Sphere());
      const material = materials.get(part.material) ?? materials.get("paint")!;
      const mesh = new T.Mesh(geometry, material);
      mesh.name = part.part;
      mesh.castShadow = part.material !== "glass";
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  function fit(mode = previousView ?? "Exterior") {
    const sphere = extent.isEmpty() ? new T.Sphere(new T.Vector3(2, 1.3, 2), 4) : extent.getBoundingSphere(new T.Sphere());
    const axis = {
      Top: [0, 1, 0.00001], Front: [0, 0, 1], Rear: [0, 0, -1], Left: [-1, 0, 0], Right: [1, 0, 0],
    }[mode as "Top" | "Front" | "Rear" | "Left" | "Right"];
    camera = axis ? orthographic : perspective;
    controls.object = camera;
    controls.enableRotate = !axis;
    camera.zoom = 1;
    const direction = axis ? new T.Vector3(...axis as [number, number, number]) : mode === "Dollhouse" ? new T.Vector3(.75, 1.2, 1) : new T.Vector3(.85, .65, 1.25);
    const aspect = layout.width / layout.height;
    const halfAngle = Math.min(T.MathUtils.degToRad(perspective.fov / 2), Math.atan(Math.tan(T.MathUtils.degToRad(perspective.fov / 2)) * aspect));
    const distance = Math.min(650, Math.max(3, sphere.radius / Math.sin(halfAngle) * 1.12));
    orthoHeight = Math.max(1, sphere.radius * 1.08 / Math.min(aspect, 1));
    controls.target.copy(sphere.center);
    camera.position.copy(sphere.center).addScaledVector(direction.normalize(), axis ? Math.max(5, sphere.radius * 2) : distance);
    projection(); controls.update(); redraw();
  }

  return {
    update(document: BuildingDocument, view: View, stairs: StairConnection[]) {
      const started = performance.now();
      if (palette !== document.materials) {
        for (const { group } of [...levels.values(), ...roofs.values()]) release(group);
        levels.clear(); roofs.clear();
        materials.forEach((material) => material.dispose()); materials.clear();
        for (const { id, color, finish } of document.materials) materials.set(id, new T.MeshStandardMaterial({ color,
          roughness: finish === "matte" ? .82 : .35, metalness: finish === "metal" ? .42 : 0,
          transparent: finish === "glass", opacity: finish === "glass" ? .43 : 1, depthWrite: finish !== "glass",
        }));
        if (!materials.has("paint")) materials.set("paint", new T.MeshStandardMaterial({ color: "#d9c4ad" }));
        palette = document.materials;
      }
      const sorted = [...document.levels].sort((a, b) => a.elevation - b.elevation);
      const ids = new Set(sorted.map(({ id }) => id));
      const roofIds = new Set(document.roofs.map(({ id }) => id));
      for (const [id, { group }] of levels) if (!ids.has(id)) { release(group); levels.delete(id); }
      for (const [id, { group }] of roofs) if (!roofIds.has(id)) { release(group); roofs.delete(id); }
      const explosion = view.mode === "Exploded" ? view.spread : 0;
      const cuttingFloor = sorted.find(({ id }) => id === view.floor) ?? sorted[0];
      for (const [index, level] of sorted.entries()) {
        const cached = levels.get(level.id);
        const foundation = index === 0;
        const incoming = stairs.filter(({ destination }) => destination === level.id).flatMap(({ layout }) => layout ?? []);
        const outgoing = stairs.filter(({ source }) => source === level.id).flatMap(({ layout }) => layout ?? []);
        const stairKey = JSON.stringify([incoming, outgoing]);
        const group = cached?.level === level && cached.foundation === foundation && cached.stairKey === stairKey ? cached.group : groupOf(levelMesh(level, foundation, incoming, outgoing));
        if (cached?.group !== group) {
          if (cached) release(cached.group);
          levels.set(level.id, { level, group, foundation, stairKey }); building.add(group);
        }
        group.position.y = metres(level.elevation) + index * 2 * explosion;
        group.visible = view.mode !== "Dollhouse" || level.elevation <= cuttingFloor.elevation;
        for (const part of group.children) {
          part.position.y = part.name === "foundation" ? -explosion : ["walls", "ceiling", "stair"].includes(part.name) ? explosion : 0;
          part.visible = part.name !== "ceiling" || !["Dollhouse", "Cutaway", "Roof hidden", "Top"].includes(view.mode);
        }
      }
      const notes: string[] = [];
      for (const roof of document.roofs) {
        const index = sorted.findIndex(({ id }) => id === roof.level);
        const level = sorted[index];
        if (!level) continue;
        const sectional = document.roofs.some((other) => other.level === roof.level && other.id !== roof.id);
        let cached = roofs.get(roof.id);
        if (!cached || cached.level !== level || cached.roof !== roof || cached.sectional !== sectional) {
          const { parts, note } = roofMesh(level, roof, sectional);
          const group = groupOf(parts);
          if (cached) release(cached.group);
          cached = { roof, level, sectional, group, note };
          roofs.set(roof.id, cached); building.add(group);
        }
        if (cached.note) notes.push(cached.note);
        cached.group.position.y = metres(level.elevation) + (index * 2 + 2) * explosion;
        cached.group.visible = !["Dollhouse", "Cutaway", "Roof hidden", "Top"].includes(view.mode);
        for (const part of cached.group.children) part.position.y = part.name === "roof covering" ? explosion : 0;
      }
      cutting.constant = metres(cuttingFloor.elevation) + 1.45;
      renderer.clippingPlanes = view.mode === "Cutaway" ? [cutting] : [];
      const firstGeometry = extent.isEmpty();
      extent = new T.Box3().setFromObject(building);
      const { lighting } = document.settings;
      scene.background = new T.Color(lighting === "Night" ? "#2d2730" : lighting === "Evening" ? "#dfbeb0" : "#eee2d5");
      daylight.intensity = lighting === "Night" ? .9 : lighting === "Evening" ? 1.5 : 2.2;
      sun.intensity = lighting === "Night" ? .28 : lighting === "Evening" ? 1.8 : 2.65;
      sun.color.set(lighting === "Evening" ? "#f8b288" : "#fff0d8");
      const center = extent.isEmpty() ? new T.Vector3() : extent.getCenter(new T.Vector3());
      fill.visible = lighting === "Night";
      fill.position.copy(center).add(new T.Vector3(0, 1, 0));
      sun.target.position.copy(center);
      sun.position.copy(center).add(new T.Vector3(-10, lighting === "Evening" ? 8 : 18, 12));
      if (view.shadows && !extent.isEmpty()) {
        const radius = Math.max(5, extent.getBoundingSphere(new T.Sphere()).radius * 1.1);
        sun.position.copy(center).add(new T.Vector3(-1, lighting === "Evening" ? .8 : 1.8, 1.2).multiplyScalar(radius));
        sun.shadow.camera.left = sun.shadow.camera.bottom = -radius;
        sun.shadow.camera.right = sun.shadow.camera.top = radius;
        sun.shadow.camera.far = radius * 5;
        sun.shadow.camera.updateProjectionMatrix();
      }
      wantsShadows = view.shadows;
      renderer.shadowMap.enabled = wantsShadows && !interacting;
      sun.castShadow = view.shadows;
      if (!walking && (previousView !== view.mode || (firstGeometry && !extent.isEmpty()))) fit(view.mode);
      previousView = view.mode;
      redraw();
      let triangles = 0;
      const furniture = new T.Box3();
      building.traverse((object) => {
        if (!(object instanceof T.Mesh)) return;
        triangles += object.geometry.getAttribute("position").count / 3;
        if (object.name === "furniture") furniture.expandByObject(object);
      });
      const furnitureBounds = furniture.isEmpty() ? "" : [...furniture.min.toArray(), ...furniture.max.toArray()].map((value) => value.toFixed(3)).join(" ");
      return { triangles, notes: [...new Set(notes)], width: extent.isEmpty() ? 0 : extent.max.x - extent.min.x, furnitureBounds, updateMs: performance.now() - started };
    },
    fit,
    size,
    capture() {
      renderer.render(scene, camera);
      return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => {
        if (blob?.size) resolve(blob); else reject(new Error("The browser couldn't capture the 3D view."));
      }, "image/png"));
    },
    walk(pose: WalkPose, yaw: number, pitch: number, eye: number) {
      walking = true;
      restoreQuality();
      controls.enabled = false;
      camera = perspective;
      perspective.zoom = 1;
      perspective.updateProjectionMatrix();
      const x = metres(pose.x), y = metres(pose.elevation + eye), z = metres(pose.y);
      perspective.position.set(x, y, z);
      perspective.lookAt(x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch));
      walkLight.position.set(x, y + .15, z);
      walkLight.visible = true;
      canvas.dataset.walkX = String(Math.round(pose.x));
      canvas.dataset.walkY = String(Math.round(pose.y));
      canvas.dataset.walkElevation = String(Math.round(pose.elevation));
      redraw();
    },
    stopWalk(mode: ViewMode) {
      if (!walking) return;
      walking = false;
      walkLight.visible = false;
      controls.enabled = true;
      delete canvas.dataset.walkX;
      delete canvas.dataset.walkY;
      delete canvas.dataset.walkElevation;
      fit(mode);
    },
    navigate(key: string) {
      if (key === "Home") return fit();
      if (["+", "=", "-"].includes(key)) {
        const scale = key === "-" ? 1.18 : .85;
        if (camera === orthographic) { camera.zoom = T.MathUtils.clamp(camera.zoom / scale, .15, 20); camera.updateProjectionMatrix(); }
        else camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
      } else if (key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown") {
        if (camera === orthographic) {
          const step = orthoHeight / camera.zoom / 7;
          const pan = new T.Vector3(key === "ArrowLeft" ? -step : key === "ArrowRight" ? step : 0, key === "ArrowUp" ? step : key === "ArrowDown" ? -step : 0, 0).applyQuaternion(camera.quaternion);
          camera.position.add(pan); controls.target.add(pan);
        } else {
          const orbit = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
          orbit.theta += key === "ArrowLeft" ? -.16 : key === "ArrowRight" ? .16 : 0;
          orbit.phi += key === "ArrowUp" ? -.16 : key === "ArrowDown" ? .16 : 0;
          camera.position.copy(controls.target).add(new T.Vector3().setFromSpherical(orbit.makeSafe()));
        }
      } else return false;
      controls.update(); redraw(); return true;
    },
    dispose(releaseContext = false) {
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect(); controls.dispose();
      controls.removeEventListener("start", lowerQuality);
      controls.removeEventListener("end", restoreQuality);
      canvas.removeEventListener("webglcontextlost", onLost);
      for (const { group } of [...levels.values(), ...roofs.values()]) release(group);
      materials.forEach((material) => material.dispose());
      renderer.dispose();
      if (releaseContext) renderer.forceContextLoss();
      else queueMicrotask(() => { if (!canvas.isConnected) renderer.forceContextLoss(); });
    },
  };
}

export async function renderStudioImage(design: BuildingDocument, view: View, stairs: StairConnection[]) {
  const canvas = document.createElement("canvas");
  const controller = viewport(canvas, () => {});
  if (!controller) throw new Error("WebGL 2 is unavailable for 3D exports.");
  try {
    controller.size(1000, 660);
    const result = controller.update(design, view, stairs);
    if (!result.triangles) throw new Error("Draw a wall or room before exporting 3D.");
    return await controller.capture();
  } finally { controller.dispose(true); }
}

export default function CustomViewport({ design, mode, floor, spread, shadows, stairs, captureRef }: {
  design: BuildingDocument; stairs: StairConnection[]; captureRef: RefObject<(() => Promise<Blob>) | null>;
} & View) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<ReturnType<typeof viewport>>(null);
  const walkButton = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [summary, setSummary] = useState({ triangles: 0, notes: [] as string[], width: 0, furnitureBounds: "", updateMs: 0 });
  const [geometryError, setGeometryError] = useState("");
  const [walking, setWalking] = useState(false);
  const [walkNotice, setWalkNotice] = useState("");

  function leaveWalk(notice = "") {
    live.current?.stopWalk(mode);
    setWalking(false);
    setWalkNotice(notice);
    walkButton.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let controller: ReturnType<typeof viewport> = null;
    try { controller = viewport(element, () => setState("unavailable")); } catch { /* preserve the working SVG workspace */ }
    live.current = controller;
    setState(controller ? "ready" : "unavailable");
    return () => { controller?.dispose(); live.current = null; };
  }, []);

  useLayoutEffect(() => {
    if (state !== "ready" || !live.current) return;
    try {
      const result = live.current.update(design, { mode: walking ? "Exterior" : mode, floor, spread, shadows }, stairs);
      setSummary(result);
      setGeometryError("");
    } catch (error) { setGeometryError(error instanceof Error ? error.message : "The model can't currently be displayed."); }
  }, [state, design, mode, floor, spread, shadows, stairs, walking]);

  useEffect(() => {
    const controller = live.current;
    if (state !== "ready" || !controller || !summary.triangles || geometryError) return;
    captureRef.current = controller.capture;
    return () => { captureRef.current = null; };
  }, [state, summary.triangles, geometryError, captureRef]);

  return <div className="drafting-3d">
    <div className="drafting-3d-scene">
      <canvas ref={canvas} aria-label={walking ? "First-person walkthrough" : "Custom 3D building model"} aria-describedby={walking ? "walk-help" : "studio-3d-controls"} tabIndex={state === "ready" ? 0 : -1}
        hidden={state === "unavailable"} onKeyDown={(event) => {
          if (walking) event.stopPropagation();
          else if (live.current?.navigate(event.key) !== false) { event.preventDefault(); event.stopPropagation(); }
        }} />
      {state === "loading" && <p role="status">Preparing 3D preview…</p>}
      {state === "unavailable" && <p role="status">3D preview needs WebGL 2. Your plan and project files are still available.</p>}
      {state === "ready" && !summary.triangles && !geometryError && <p role="status">Draw a wall or room to see it in 3D.</p>}
      {geometryError && <p role="alert">{geometryError}</p>}
    </div>
    {state === "ready" && <div id="studio-3d-controls" className="drafting-toolbar">
      {!walking && <button type="button" onClick={() => live.current?.fit()}>Fit 3D model</button>}
      <button ref={walkButton} aria-pressed={walking} type="button" onClick={() => {
        if (walking) leaveWalk();
        else { setWalkNotice(""); setWalking(true); }
      }}>{walking ? "Exit walkthrough" : "Enter walkthrough"}</button>
      {!walking && <span>Drag to orbit · Right-drag to pan · Scroll to zoom · Arrow keys and +/− on the model</span>}
      <output aria-label="3D mesh triangle count" data-width={summary.width.toFixed(3)} data-furniture-bounds={summary.furnitureBounds} data-mesh-ms={summary.updateMs.toFixed(2)}>{summary.triangles} triangles</output>
      {summary.notes.map((note) => <span role="status" key={note}>{note}</span>)}
    </div>}
    {walkNotice && <p className="drafting-message" role="status">{walkNotice}</p>}
    {walking && state === "ready" && <WalkthroughControls canvas={canvas} levels={design.levels} floor={floor} stairs={stairs}
      display={(pose, yaw, pitch, eye) => live.current?.walk(pose, yaw, pitch, eye)} onExit={leaveWalk} />}
  </div>;
}
