# Test evidence

## HS-00 baseline — `a2f69ad`

Node 22.23.4, npm 10.9.9, Chromium 160.0.8195.19 (Playwright 1.66.0, software WebGL via SwiftShader), Linux / Intel Core i5-4570.

| Check | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run typecheck` | Pass |
| Standalone unit suite | No unit suite at baseline |
| `NEXT_PUBLIC_BASE_PATH=/phelembe-design-construction npm run build` | Pass; home and House Studio statically exported |
| `NEXT_PUBLIC_BASE_PATH=/phelembe-design-construction npm run validate:export` | Pass; both routes and 10 original asset hashes |
| `NEXT_PUBLIC_BASE_PATH=/phelembe-design-construction npm test` | 10 passed (28.3s); navigation and responsive layouts at 320–1440px, hero, lightbox, preset/3D/plan/quote synchronization and WebGL fallback |

Baseline captures at 1440 × 1000 (`prefers-reduced-motion: reduce`): `/tmp/opencode/phelembe-v2/baseline-home.png` and `/tmp/opencode/phelembe-v2/baseline-quick.png`. The export contained 1.2 MiB of static chunks on disk; this is not a measurement of page transfer size.

## HS-01

- ESLint, TypeScript, GitHub Pages build and export validation passed.
- Pages Playwright: 16 passed (1.5m), including all ten baseline regressions, five pure/model/mesh tests and the browser conversion/undo/redo test. The first run exposed an ambiguous text selector (`Floor Plan` also matches `Customise this floor plan`); existing assertions now select the exact button in the visualisation controls.
- Reviewed `/tmp/opencode/phelembe-v2/hs01-quick.png` against the baseline. The guided composition is retained; the additional mode and conversion controls take more space and segmented side walls show minor seams. The HS-01 capture uses the dev server, which includes a development indicator.

## HS-02

- ESLint, TypeScript, Pages build, original route/asset export validation, and `git diff --check` passed.
- Pages Playwright: **24 passed** (48.4s). New checks draft a room with a real pointer drag, add an adjoining room numerically, verify a single shared wall, resize by exact dimensions, place a door and window, reject an overlapping opening, undo/redo, and move a shared vertex in an L-shaped plan. Responsive checks exercise expanded and normal layouts plus numeric room creation at 320, 375, 768, 1024, 1440 and 1920 px.
- Desktop and mobile template captures: `/tmp/opencode/phelembe-v2/hs02-custom-1440.png` and `/tmp/opencode/phelembe-v2/hs02-custom-375.png`.

## HS-03

- ESLint, TypeScript, Pages build, export validation and `git diff --check` passed. `npm audit --omit=dev --audit-level=high` reported zero vulnerabilities at the time of the check.
- Pages Playwright: **29 passed** (1m). Domain assertions cover concave winding, area, bounds, finite output, deterministic joins, and through-wall ray tests distinguishing solid structure from window/door openings. Browser assertions cover live 3D width and triangle changes, undo, roof/exploded view and JSON download with WebGL disabled.
- Split and exploded viewport captures: `/tmp/opencode/phelembe-v2/hs03-split.png` and `/tmp/opencode/phelembe-v2/hs03-exploded.png`.

## HS-04

- ESLint, TypeScript, Pages build, export validation and `git diff --check` passed.
- Pages Playwright: **32 passed** (1.1m). The browser test duplicates and renames a floor, connects a U-shaped stair, verifies the upper well and renders the hip roof in exploded 3D. Domain tests raycast through the generated slab opening for all three stair shapes, check the upper rise, and assert roof extents for flat, gable, shed and hip types.
- The initial run identified a missing exact accessible label for the floor picker and timed out under host contention. After the label fix and removal of that timed-out run's local preview process, the complete suite passed.
- Multi-storey capture: `/tmp/opencode/phelembe-v2/hs04-multi-storey.png`.

## HS-05

- ESLint, TypeScript, Pages build, export validation and `git diff --check` passed. Production dependency audit reported zero vulnerabilities.
- Full Pages run passed 34 of 35 checks, including all regressions and a real drag/rotate/duplicate/delete workflow that verifies world-space 3D bounds. The sole failure assumed three solids for every item, incorrectly excluding the two-piece counter. The revised catalogue assertion checks finite, positive primitives and rotated bounds; all seven geometry tests then passed against the same export.
- Furnished interior capture: `/tmp/opencode/phelembe-v2/hs05-furnished.png`.

## HS-06

- ESLint, TypeScript, Pages build, export validation and `git diff --check` passed.
- Pages Playwright: **39 passed** (1.4m). The browser entered a custom two-room plan, crossed its doorway, stopped at the far wall, and returned focus to the walkthrough trigger after Escape. A blank plan reported no interior spawn and returned to orbit. Domain assertions cover swept collision against walls and windows, true doorway clearance, climbing to an upper slab and refusing to fall into its well.
- First-person capture: `/tmp/opencode/phelembe-v2/hs06-walkthrough.png`.

## HS-07

- ESLint, TypeScript, Pages build, export validation and `git diff --check` passed. The dependency audit after adding jsPDF found zero reported vulnerabilities.
- Pages Playwright: **44 passed** (1.5m). Persistence survived reload; project duplication and confirmed deletion succeeded. JSON was deep-equal on export/import/export in a fresh browser session. Malformed import and blocked browser storage were handled in the editor; blocked WebGL still exported SVG and a 2D PDF. The browser verified a safe XML sheet, two non-empty PNGs, a multi-page PDF, and the exact WhatsApp destination and message. Early test attempts found overly broad text locators; the quotation editor now mounts when disclosed, and the notes test selects the exact accessible textbox.
- Export preview: `/tmp/opencode/phelembe-v2/hs07-export-preview.png`. Checked `/tmp/opencode/phelembe-v2/hs07-example-design-pack.pdf` with `pdfinfo` and `pdftotext`: 105,770 bytes, two A4 pages, no JavaScript, readable schedule and full disclaimer. Raster proof: `/tmp/opencode/phelembe-v2/hs07-pdf-cover.png`.
