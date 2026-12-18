"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { BuildingDocument } from "../../lib/studio/document";
import { disclaimer, downloadBlob, projectFilename } from "../../lib/studio/project-summary";
import type { StairConnection } from "../../lib/studio/storeys";
import type { ViewMode } from "./custom-viewport";
import { fitPlan, PlanDrawing, StairDrawing } from "./plan-editor";

function svgSnapshot(node: SVGSVGElement) {
  return new Blob([new XMLSerializer().serializeToString(node)], { type: "image/svg+xml;charset=utf-8" });
}

async function pngSnapshot(svg: Blob) {
  const url = URL.createObjectURL(svg);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("PNG export needs a 2D canvas.");
    ctx.drawImage(image, 0, 0);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => {
      if (blob?.size) resolve(blob); else reject(new Error("The browser couldn't encode this plan as PNG."));
    }, "image/png"));
  } finally { URL.revokeObjectURL(url); }
}

const sheetWidth = 1280;
const sheetHeight = 920;
const disclaimerLines = [
  "This design is a conceptual visualisation intended for planning and consultation. It is not a certified architectural drawing,",
  "structural engineering design, or approved construction plan. Professional assessment and applicable approvals are required before construction.",
];

export default function ExportTools({ design, active, stairs, spread, captureRef }: {
  design: BuildingDocument; active: string; stairs: StairConnection[]; spread: number; captureRef: RefObject<(() => Promise<Blob>) | null>;
}) {
  const svgs = useRef(new Map<string, SVGSVGElement>());
  const [floor, setFloor] = useState(active);
  const selected = design.levels.some(({ id }) => id === floor) ? floor : active;
  const [mode, setMode] = useState<"current" | "Exterior" | "Dollhouse" | "Exploded">("Exterior");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState(false);
  const [pack, setPack] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const activePanel = useRef(true);
  const filename = projectFilename(design.name);

  useEffect(() => { activePanel.current = true; return () => { activePanel.current = false; }; }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function svg(id: string) {
    const node = svgs.current.get(id);
    if (!node) throw new Error("The floor plan could not be prepared.");
    return svgSnapshot(node);
  }
  async function render(mode: ViewMode) {
    const { renderStudioImage } = await import("./custom-viewport");
    return renderStudioImage(design, { mode, floor: selected, spread, shadows: false }, stairs);
  }
  async function run(operation: () => Promise<string>) {
    setPending(true); setStatus(""); setError(false);
    try { setStatus(await operation()); }
    catch (problem) { setStatus(problem instanceof Error ? problem.message : "The export could not be created."); setError(true); }
    finally { setPending(false); }
  }
  async function packPdf() {
    const { createDesignPack } = await import("../../lib/studio/design-pack");
    const floorImages = new Map<string, Blob>();
    for (const level of design.levels) floorImages.set(level.id, await pngSnapshot(svg(level.id)));
    const exterior = await render("Exterior").catch(() => null);
    const pdf = await createDesignPack(design, floorImages, exterior);
    if (!activePanel.current) return "Export panel closed.";
    setPack(pdf);
    setPreview(URL.createObjectURL(pdf));
    downloadBlob(pdf, `${filename}-design-pack.pdf`);
    return exterior ? "Conceptual PDF design pack downloaded." : "PDF downloaded with plans and schedule. The 3D preview could not be captured.";
  }
  async function sharePack() {
    if (!pack) return "Download a design pack first.";
    const file = new File([pack], `${filename}-design-pack.pdf`, { type: "application/pdf" });
    if (typeof navigator.share !== "function" || !navigator.canShare?.({ files: [file] })) {
      downloadBlob(pack, file.name);
      return "File sharing isn't available in this browser. The design pack was downloaded instead.";
    }
    try { await navigator.share({ files: [file], title: design.name }); return "Share sheet closed."; }
    catch (issue) { if (issue instanceof DOMException && issue.name === "AbortError") return "Sharing cancelled."; throw issue; }
  }

  return <section className="drafting-export" aria-label="Plan and design pack exports">
    <div className="drafting-toolbar">
      <label>Export floor<select value={selected} onChange={(event) => setFloor(event.target.value)}>{design.levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}</select></label>
      <button disabled={pending} onClick={() => void run(async () => {
        downloadBlob(svg(selected), `${filename}-${projectFilename(design.levels.find(({ id }) => id === selected)!.name)}.svg`);
        return "Vector floor plan downloaded.";
      })}>Download floor plan SVG</button>
      <button disabled={pending} onClick={() => void run(async () => { downloadBlob(await pngSnapshot(svg(selected)), `${filename}-floor-plan.png`); return "Floor plan PNG downloaded."; })}>Download floor plan PNG</button>
      <label>3D export view <select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}><option value="current">Current camera</option><option>Exterior</option><option>Dollhouse</option><option>Exploded</option></select></label>
      <button disabled={pending} onClick={() => void run(async () => {
        const capture = captureRef.current;
        if (mode === "current" && !capture) throw new Error("Open a working 3D preview to capture the current camera.");
        const image = mode === "current" ? await capture!() : await render(mode);
        downloadBlob(image, `${filename}-${mode.toLowerCase()}-3d.png`);
        return "3D PNG downloaded.";
      })}>Download 3D PNG</button>
    </div>
    <div className="drafting-toolbar">
      <button disabled={pending} onClick={() => void run(packPdf)}>Download design pack</button>
      {preview && <a className="text-link" href={preview} target="_blank" rel="noopener noreferrer">Open last design pack PDF</a>}
      {pack && <button disabled={pending} onClick={() => void run(sharePack)}>Share design pack file</button>}
    </div>
    {pending && <p role="status">Preparing export locally…</p>}
    {status && <p role={error ? "alert" : "status"}>{status}</p>}
    <p>Review your floor plan sheet below. The PDF includes every floor, the room schedule, and a 3D exterior where WebGL is available.</p>
    {design.levels.map((level) => {
      const view = fitPlan(level);
      const isSelected = selected === level.id;
      return <figure key={level.id} hidden={!isSelected}>
        <svg ref={(node) => { if (node) svgs.current.set(level.id, node); else svgs.current.delete(level.id); }}
          role="img" aria-label={`${level.name} export preview`} xmlns="http://www.w3.org/2000/svg" width={sheetWidth} height={sheetHeight} viewBox={`0 0 ${sheetWidth} ${sheetHeight}`} fontFamily="Arial, sans-serif">
          <title>{`${design.name} — ${level.name}`}</title><desc>{disclaimer}</desc>
          <rect width={sheetWidth} height={sheetHeight} fill="#fbf7f1" />
          <text x="36" y="50" fontSize="23" fontWeight="bold" fill="#70191d">PHELEMBE DESIGN &amp; CONSTRUCTION</text>
          <text x="36" y="102" fontSize="34" fontFamily="Georgia, serif" fill="#242424">{design.name.slice(0, 53)} — {level.name.slice(0, 48)}</text>
          <svg x="36" y="134" width="1208" height="622" viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}>
            <PlanDrawing level={level} labelSize={view.width * .018} />
            <StairDrawing level={level.id} stairs={stairs.filter(({ source, destination }) => source === level.id || destination === level.id)} />
          </svg>
          <path d="M 36 786 H 1244" stroke="#b9a58e" />
          {disclaimerLines.map((line, index) => <text key={line} x="36" y={818 + index * 24} fontSize="16" fill="#483729">{line}</text>)}
          <text x="36" y="893" fontSize="17" fill="#70191d">Mbombela, Mpumalanga · WhatsApp +27 72 089 0679 · Not to scale when printed</text>
        </svg>
      </figure>;
    })}
  </section>;
}
