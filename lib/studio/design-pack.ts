import type { BuildingDocument } from "./document";
import { disclaimer, projectSummary } from "./project-summary";

export async function createDesignPack(design: BuildingDocument, floorImages: Map<string, Blob>, exterior: Blob | null) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const summary = projectSummary(design);
  pdf.setProperties({ title: `${design.name} – Conceptual design pack`, author: "Phelembe Design & Construction", subject: "Residential design concept" });
  const width = 182;

  function header(title: string) {
    pdf.setFillColor("#f3ede5"); pdf.rect(0, 0, 210, 33, "F");
    pdf.setTextColor("#70191d"); pdf.setFont("helvetica", "bold"); pdf.setFontSize(10);
    pdf.text("PHELEMBE DESIGN & CONSTRUCTION", 14, 12);
    pdf.setFont("times", "bold"); pdf.setFontSize(22);
    pdf.text(title, 14, 26);
    pdf.setFont("helvetica", "normal"); pdf.setTextColor("#242424");
  }
  function footer() {
    pdf.setDrawColor("#b9a58e"); pdf.line(14, 266, 196, 266);
    pdf.setFontSize(8); pdf.setFont("helvetica", "normal"); pdf.setTextColor("#483729");
    pdf.text(pdf.splitTextToSize(disclaimer, width), 14, 271);
    pdf.text("Mbombela, Mpumalanga  |  WhatsApp +27 72 089 0679", 14, 287);
    pdf.text(String(pdf.getCurrentPageInfo().pageNumber), 196, 287, { align: "right" });
    pdf.setTextColor("#242424");
  }
  async function image(blob: Blob, x: number, y: number, w: number, h: number) {
    pdf.addImage(new Uint8Array(await blob.arrayBuffer()), "PNG", x, y, w, h, undefined, "FAST");
  }
  function body(text: string, y: number, maxWidth = width) {
    pdf.setFontSize(10);
    const lines: string[] = pdf.splitTextToSize(text, maxWidth);
    pdf.text(lines, 14, y);
    return y + lines.length * 4.5;
  }

  header("Conceptual residence");
  pdf.setFont("helvetica", "bold");
  let y = body(design.name, 43);
  pdf.setFont("helvetica", "normal");
  y = body(`Design created: ${design.createdAt.slice(0, 10)}`, y + 2);
  if (exterior) { await image(exterior, 14, y + 4, width, width * .66); y += width * .66 + 10; }
  else y = body("Exterior preview unavailable. The plan sheets and room schedule are included.", y + 7);
  y = body(`${summary.floors.length} storeys  |  ${summary.rooms} rooms  |  ${summary.area.toFixed(2)} m² (wall centre lines)`, y + 6);
  y = body(`Bedrooms: ${summary.beds}  |  Bathrooms: ${summary.baths}`, y + 2);
  y = body(`Roof: ${summary.roofs.join(", ") || "Not specified"}`, y + 2);
  body(`Materials: ${summary.materials.slice(0, 14).join(", ") || "Not specified"}${summary.materials.length > 14 ? " (additional finishes in the project file)" : ""}`, y + 2);
  footer();

  for (const { level, rooms } of summary.floors) {
    pdf.addPage(); header("Floor plan");
    let row = body(`${level.name}  |  Elevation ${(level.elevation / 1000).toFixed(2)} m`, 42);
    const preview = floorImages.get(level.id);
    if (preview) { await image(preview, 14, row + 3, width, width * 920 / 1280); row += width * 920 / 1280 + 8; }
    pdf.setFont("helvetica", "bold"); row = body("Room schedule · Areas at wall centre lines", row + 5); pdf.setFont("helvetica", "normal");
    if (!rooms.length) body("No named rooms on this floor.", row + 4);
    for (const entry of rooms) {
      if (row > 256) { footer(); pdf.addPage(); header("Room schedule (continued)"); row = body(level.name, 42) + 4; }
      const label = `${entry.name} (${entry.type})`;
      const lines: string[] = pdf.splitTextToSize(label, 145);
      pdf.text(lines, 14, row);
      pdf.text(`${entry.area.toFixed(2)} m²`, 196, row, { align: "right" });
      row += Math.max(6, lines.length * 4.5);
    }
    footer();
  }

  if (design.notes.trim() || summary.materials.length > 14) {
    pdf.addPage(); header("Project notes");
    pdf.setFontSize(10);
    const notes = [design.notes.trim(), summary.materials.length > 14 ? `Selected materials: ${summary.materials.join(", ")}` : ""].filter(Boolean).join("\n\n");
    let row = 43;
    const lines: string[] = pdf.splitTextToSize(notes, width);
    for (const line of lines) {
      if (row > 255) { footer(); pdf.addPage(); header("Project notes (continued)"); pdf.setFontSize(10); row = 43; }
      pdf.text(line, 14, row); row += 5;
    }
    footer();
  }
  return pdf.output("blob");
}
