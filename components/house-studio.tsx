"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Box, Layers3, Ruler } from "lucide-react";
import { finishes, initialConfig, quoteMessage, type HouseConfig } from "../lib/house";
import { blankBuilding, date, makeId, type BuildingDocument } from "../lib/studio/document";
import { quickDocument } from "../lib/studio/presets";
import { whatsapp } from "../lib/site";
import { WhatsApp } from "./brand-icons";
import { FloorPlan } from "./floor-plan";

const HouseViewport = dynamic(() => import("./house-viewport"), {
  ssr: false,
  loading: () => <div className="viewport-wrap"><p className="viewer-notice" role="status">Loading the 3D model…</p></div>,
});

const CustomDesign = dynamic(() => import("./studio/custom-design"), {
  ssr: false,
  loading: () => <p role="status">Opening the drafting workspace…</p>,
});

const modes = [
  { value: "3d", label: "3D View", icon: Box },
  { value: "plan", label: "Floor Plan", icon: Ruler },
  { value: "exploded", label: "Exploded View", icon: Layers3 },
] as const;

function Options<T extends string | number>({ label, options, value, change }: {
  label: string; options: readonly T[]; value: T; change: (value: T) => void;
}) {
  return <fieldset className="config-field">
    <legend>{label}</legend>
    <div className="config-options">
      {options.map((option) => <label key={option}>
        <input type="radio" name={label} checked={value === option} onChange={() => change(option)} />
        <span>{option}</span>
      </label>)}
    </div>
  </fieldset>;
}

export function HouseStudio() {
  const [config, setConfig] = useState(initialConfig);
  const [mode, setMode] = useState<(typeof modes)[number]["value"]>("3d");
  const [custom, setCustom] = useState<BuildingDocument | null>(null);
  const [customActive, setCustomActive] = useState(false);
  const [restoreCustom, setRestoreCustom] = useState(true);
  const model = useMemo(() => quickDocument(config), [config]);
  function update<K extends keyof HouseConfig>(key: K, value: HouseConfig[K]) {
    setConfig((previous) => ({ ...previous, [key]: value }));
  }

  return <>
  <div className="mode-buttons studio-design-modes" role="group" aria-label="Design mode">
    <button type="button" aria-pressed={!customActive} onClick={() => setCustomActive(false)}>Quick Design</button>
    <button type="button" aria-pressed={customActive} onClick={() => {
      setCustom(custom ?? blankBuilding());
      setCustomActive(true);
    }}>Custom Design</button>
  </div>
  {!customActive && <div className="studio-grid">
    <section className="studio-view" aria-label="House visualisation">
      <div className="mode-buttons" role="group" aria-label="Visualisation mode">
        {modes.map(({ value, label, icon: Icon }) => <button key={value} type="button" aria-pressed={mode === value}
          onClick={() => setMode(value)}><Icon size={17} aria-hidden /> {label}</button>)}
      </div>
      <div className="visualisation">
        {mode === "plan" ? <FloorPlan model={model} /> :
          <HouseViewport model={model} exploded={mode === "exploded"} showPlan={() => setMode("plan")} />}
      </div>
    </section>
    <section className="studio-controls" aria-labelledby="configure">
      <h2 id="configure">Configure your design</h2>
      <Options label="Bedrooms" options={[2, 3, 4, 5] as const} value={config.bedrooms} change={(value) => update("bedrooms", value)} />
      <Options label="Storeys" options={[1, 2] as const} value={config.storeys} change={(value) => update("storeys", value)} />
      <Options label="Roof" options={["Flat", "Pitched"] as const} value={config.roof} change={(value) => update("roof", value)} />
      <Options label="Exterior finish" options={Object.keys(finishes) as HouseConfig["finish"][]} value={config.finish} change={(value) => update("finish", value)} />
      <Options label="Lighting" options={["Day", "Night"] as const} value={config.lighting} change={(value) => update("lighting", value)} />
      <button type="button" className="button outline studio-quote" onClick={() => {
        if (custom && !window.confirm("Replace the current custom workspace with this Quick Design floor plan?")) return;
        setRestoreCustom(false);
        setCustom(quickDocument(config, makeId(), date()));
        setCustomActive(true);
      }}>Customise this floor plan</button>
      <a className="button whatsapp studio-quote" href={whatsapp(quoteMessage(config))}><WhatsApp /> Request a Studio Quote</a>
    </section>
  </div>}
  {custom && <div hidden={!customActive}><CustomDesign key={custom.id} initial={custom} restore={restoreCustom} active={customActive} /></div>}
  </>;
}
