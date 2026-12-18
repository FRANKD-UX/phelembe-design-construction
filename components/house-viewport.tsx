"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Minus, Plus, RotateCcw, RotateCw, Scan } from "lucide-react";
import { asset } from "../lib/site";
import type { BuildingDocument } from "../lib/studio/document";
import { bounds } from "../lib/studio/planar";
import { createHouse, disposeHouse } from "../lib/house-geometry";

export type ViewProps = { model: BuildingDocument; exploded: boolean; showPlan: () => void };
type CameraAction = "left" | "right" | "up" | "down" | "in" | "out" | "reset";

function createViewport(canvas: HTMLCanvasElement, onLost: () => void) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(33, 1, .1, 140);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 5;
  controls.maxDistance = 80;
  controls.minPolarAngle = .2;
  controls.maxPolarAngle = Math.PI * .49;
  const ambient = new T.HemisphereLight("#fff2e2", "#806c5a", 2);
  const sun = new T.DirectionalLight("#fff0d9", 2.8);
  sun.position.set(-9, 16, 12);
  scene.add(ambient, sun);
  let house: T.Group | undefined;
  let marker = "";
  const render = () => { if (house) renderer.render(scene, camera); };

  function reset() {
    if (!house) return;
    const sphere = new T.Box3().setFromObject(house).getBoundingSphere(new T.Sphere());
    const vertical = T.MathUtils.degToRad(camera.fov / 2);
    const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
    const distance = 1.13 * sphere.radius / Math.sin(Math.min(horizontal, vertical));
    controls.target.copy(sphere.center);
    controls.target.y -= sphere.radius * .06;
    const direction = new T.Vector3(.75, .55, 1.15).normalize();
    camera.position.copy(controls.target).addScaledVector(direction, distance);
    controls.update();
    render();
  }

  const resize = new ResizeObserver(() => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    reset();
  });
  resize.observe(canvas);
  controls.addEventListener("change", render);
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    update(model: BuildingDocument, exploded: boolean) {
      if (house) {
        scene.remove(house);
        disposeHouse(house);
      }
      house = createHouse(model, exploded);
      scene.add(house);
      const night = model.settings.lighting === "Night";
      scene.background = new T.Color(night ? "#282430" : "#e4d7c7");
      ambient.intensity = night ? .65 : 2;
      sun.intensity = night ? .45 : 2.8;
      const { width } = bounds(model.levels[0].vertices);
      const nextMarker = `${width}/${model.levels.length}/${model.roofs[0]?.type}/${exploded}`;
      if (marker !== nextMarker) reset();
      else render();
      marker = nextMarker;
    },
    move(action: CameraAction) {
      if (action === "reset") return reset();
      const offset = camera.position.clone().sub(controls.target);
      const orbit = new T.Spherical().setFromVector3(offset);
      if (action === "left") orbit.theta -= Math.PI / 9;
      if (action === "right") orbit.theta += Math.PI / 9;
      if (action === "up") orbit.phi = Math.max(controls.minPolarAngle, orbit.phi - .17);
      if (action === "down") orbit.phi = Math.min(controls.maxPolarAngle, orbit.phi + .17);
      if (action === "in") orbit.radius = Math.max(controls.minDistance, orbit.radius / 1.2);
      if (action === "out") orbit.radius = Math.min(controls.maxDistance, orbit.radius * 1.2);
      camera.position.copy(controls.target).add(new T.Vector3().setFromSpherical(orbit));
      controls.update();
      render();
    },
    dispose() {
      resize.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      controls.dispose();
      if (house) disposeHouse(house);
      renderer.dispose();
    },
  };
}

const keys: Record<string, CameraAction> = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", "+": "in", "=": "in", "-": "out", Home: "reset",
};

export default function HouseViewport({ model, exploded, showPlan }: ViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<ReturnType<typeof createViewport>>(null);
  const [availability, setAvailability] = useState<"loading" | "available" | "unavailable">("loading");

  useEffect(() => {
    if (!canvas.current) return;
    // The renderer and status are initialized together after the canvas mounts.
    let controller: ReturnType<typeof createViewport> = null;
    try {
      controller = createViewport(canvas.current, () => setAvailability("unavailable"));
    } catch {
      controller = null;
    }
    viewport.current = controller;
    setAvailability(controller ? "available" : "unavailable");
    return () => {
      controller?.dispose();
      viewport.current = null;
    };
  }, []);

  useEffect(() => {
    viewport.current?.update(model, exploded);
  }, [model, exploded, availability]);

  return <div className="viewport-wrap">
    <div className="viewport-scene">
      <canvas ref={canvas} tabIndex={availability === "available" ? 0 : -1}
        aria-hidden={availability !== "available"} aria-label={exploded ? "Exploded structural model" : "Interactive 3D house model"}
        aria-describedby="camera-help" onKeyDown={(event) => {
          const action = keys[event.key];
          if (!action) return;
          event.preventDefault();
          viewport.current?.move(action);
        }} />
      {availability === "loading" && <p className="viewer-notice" role="status">Loading the 3D model…</p>}
      {availability === "unavailable" && <div className="viewport-fallback">
        <Image src={asset("studio/studio-feature.webp")} alt="Illustrative House Studio preview" fill sizes="(max-width: 800px) 100vw, 65vw" />
        <div className="fallback-copy"><p role="status">3D is unavailable on this device.</p>
          <button className="button outline" onClick={showPlan}>View the interactive floor plan</button></div>
      </div>}
    </div>
    {availability === "available" && <div className="camera-ui">
      <div className="camera-controls" aria-label="Camera controls">
        <button className="icon-button" aria-label="Orbit left" onClick={() => viewport.current?.move("left")}><RotateCcw size={17} aria-hidden /></button>
        <button className="icon-button" aria-label="Orbit right" onClick={() => viewport.current?.move("right")}><RotateCw size={17} aria-hidden /></button>
        <button className="icon-button" aria-label="Zoom in" onClick={() => viewport.current?.move("in")}><Plus size={19} aria-hidden /></button>
        <button className="icon-button" aria-label="Zoom out" onClick={() => viewport.current?.move("out")}><Minus size={19} aria-hidden /></button>
        <button className="icon-button" aria-label="Reset camera" onClick={() => viewport.current?.move("reset")}><Scan size={17} aria-hidden /></button>
      </div>
      <p id="camera-help" className="camera-help">Drag to orbit. On the model, use arrow keys to orbit, + / − to zoom, and Home to reset.</p>
    </div>}
  </div>;
}
