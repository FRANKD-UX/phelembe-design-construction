import type { Opening } from "./document";

/** Rectangles in local wall coordinates: horizontal run and elevation above finished floor. */
export function wallPanels(run: number, height: number, openings: Opening[]) {
  const boundaries = [...new Set([0, run, ...openings.flatMap(({ offset, width }) => [offset, offset + width])])].sort((a, b) => a - b);
  const panels: { start: number; end: number; base: number; top: number }[] = [];
  for (let index = 1; index < boundaries.length; index++) {
    const start = boundaries[index - 1];
    const end = boundaries[index];
    if (start >= run || end <= start) continue;
    const holes = openings.filter(({ offset, width }) => offset < end && offset + width > start).sort((a, b) => a.sill - b.sill);
    let base = 0;
    for (const { sill, height: openingHeight } of holes) {
      if (sill > base && base < height) panels.push({ start, end: Math.min(end, run), base, top: Math.min(sill, height) });
      base = sill + openingHeight;
    }
    if (base < height) panels.push({ start, end: Math.min(end, run), base, top: height });
  }
  return panels;
}
