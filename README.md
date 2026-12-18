# Phelembe Design & Construction

**100 Websites Challenge — Website 006**  
**North Star:** From Lines to Life / B1 — Cinematic Architecture (warm palette)  
**Status:** Published frontend and House Studio 2.0 — completed portfolio project.

[Live website](https://frankd-ux.github.io/phelembe-design-construction/) · [House Studio](https://frankd-ux.github.io/phelembe-design-construction/house-studio/) · [Approved North Star](design/north-star-approved.webp)

An independent website concept for a residential design and construction business in Mbombela, Mpumalanga, South Africa. The project combines an editorial marketing site with a client-facing architectural concept editor. Rather than simply displaying houses, it lets a prospective client explore a design, develop their own layout, and bring a more concrete brief to a consultation.

![Illustrative hero residence, finished stage](public/assets/hero/finished-residence.webp)

## Design rationale

The approved B1 direction, **From Lines to Life**, connects architectural drafting to the finished home. The [approved design reference](design/north-star-approved.webp) governs the visual direction; the [supporting variant](design/north-star-variant.webp) is not a replacement.

| Design decision | Why it was chosen |
| --- | --- |
| Architectural wireframe-to-render reveal | A single residence is the focus of an architectural advertisement, visually expressing the journey from a plan to a built home rather than presenting a collage. |
| Warm ivory, burgundy, earth brown and sandstone | These colours evoke plaster, brick, timber and natural materials. The restrained, revised palette avoids the generic neon accents, futuristic glow and excessive gradients of the earlier direction. |
| Charcoal, editorial serif headings and modern body text | Playfair Display gives the headings an architectural-publication character; Inter keeps navigation, descriptions and controls legible. |
| Editorial layout and generous spacing | Photography and hierarchy communicate the business's two core offerings before inviting visitors to take action. |
| Guided and custom Studio modes | Quick Design makes exploration approachable, while Custom Design gives clients control without forcing them to learn professional CAD software. |
| Consultation and WhatsApp handoff | A visitor can turn an exploratory concept into a structured brief using the business's supplied contact channel. |

The homepage preserves the original hierarchy: cinematic hero, design-to-construction process, services, Studio preview, illustrative concepts and consultation. Hero pause/replay and reduced-motion support make the reveal optional; the gallery includes a keyboard-accessible lightbox. The warm visual language continues into the Studio, with technical drafting controls isolated from the marketing homepage.

## House Studio 2.0 — implemented features

### Quick Design (preserved)

- Configure two to five bedrooms, one or two storeys, a flat or pitched roof, finish and day/night lighting.
- Inspect the generated concept in an interactive 3D preview, floor plan or exploded view.
- Review a structured WhatsApp quotation, or select **Customise this floor plan** to copy the concept into an independent editable project. Editing the copy does not alter the guided configuration.

### Custom Design

| Capability | Implementation |
| --- | --- |
| Floor plan drafting | Start blank, use a template, convert a Quick Design or import a saved project. Draw rectangular/polygonal rooms and free-angle walls, edit vertices and precise dimensions, snap to a grid, measure, pan and zoom. |
| Openings and geometry | Insert wall-bound doors and windows; shared wall topology, room labels, area schedules and validation update from the same document. Invalid operations are rejected rather than corrupting the plan. |
| Levels, stairs and roofs | Add, rename and duplicate floors; configure elevations, slabs and ceilings; place straight, L-shaped or U-shaped stairs with derived wells; configure flat, gable, shed and hip roofs on supported footprints. |
| Live procedural 3D | Plan-only, 3D-only and split views; orbit, cutaway and exploded inspection. Validated edits rebuild affected geometry without submitting an external rendering request. |
| Furniture and finishes | 34 procedural furniture and fixture items with editable dimensions, rotation, materials/colours and placement warnings. Plan footprints and displayed 3D objects share the same transforms. |
| First-person walkthrough | Move through supported interiors and doorways, with wall collision and floor/stair support; keyboard and touch controls and drag-to-look. |
| Undo/redo and project library | Up to 40 prior validated snapshots; named projects, thumbnails, duplication, deletion, autosave and reopening on the current browser using IndexedDB. |
| Portable exports | Versioned `.phelembe.json` project files, SVG and PNG plans, 3D PNG (WebGL required), and an A4 PDF concept pack containing plans, summary and schedule. A complete 2D PDF remains available without WebGL. |
| Consultation | Review and edit a structured WhatsApp summary before opening the conversation; attach exported files manually. |

**There is no AI model at runtime, backend, paid API, external rendering service, account requirement or API key.** The architectural imagery is AI-generated illustrative content; the interactive layouts, geometry, furniture and rendering are produced deterministically by code on the visitor's device. These are separate aspects of the project.

## Technical architecture

**Stack:** Next.js (static export), React, TypeScript, native SVG and Pointer Events, Three.js, IndexedDB, jsPDF, and Playwright. Locally bundled fonts, static assets and a configurable base path support GitHub Pages deployment.

```mermaid
flowchart TD
  A[Quick Design generator] --> B[Versioned BuildingDocument]
  C[Custom SVG editor and inspector] -->|Validated commands| B
  D[Validated project JSON import] --> B
  B --> E[Topology and derived geometry]
  E --> F[2D plan and dimensions]
  E --> G[Procedural mesh buffers]
  G --> H[Three.js orbit, cutaway, exploded and walkthrough]
  B --> I[Room schedule and quote]
  B --> J[IndexedDB project library]
  F --> K[Local file exports]
  H --> K
  I --> K
```

- **Single source of truth:** a renderer-independent, versioned `BuildingDocument` stores integer millimetres, shared vertices, walls, openings, room boundaries, floors, furniture and roof definitions. Three.js converts plan coordinates to metres. The plan, 3D view, schedule and quotation derive from that document rather than maintaining separate layouts.
- **Geometry engine:** transactional topology normalisation splits wall intersections and preserves valid attached apertures. Closed graph faces determine rooms; concave faces are triangulated, wall bands leave actual apertures, and slab geometry accounts for stairwell openings. Roof facets and furniture are procedural meshes.
- **Editor and history:** native SVG, pointer/touch interaction and HTML numeric forms feed validated commands. Immutable snapshots provide undo/redo; drag previews commit only on release.
- **Rendering and loading:** unchanged level and roof geometry is cached, meshes are batched by layer/material, renders occur on demand, and raster resolution is reduced during orbit. The editor, custom 3D and PDF modules load lazily. The marketing homepage does not load the Studio renderer.
- **Persistence and privacy:** local IndexedDB stores projects and thumbnails. The closed version-1 JSON schema validates imports, with a 2 MB input limit. Geometry and project data stay on-device until the visitor explicitly exports or opens the WhatsApp handoff.

Engineering records: [architecture](docs/house-studio-v2/architecture.md) · [decisions](docs/house-studio-v2/decisions.md) · [milestones](docs/house-studio-v2/milestones.md) · [test evidence](docs/house-studio-v2/test-evidence.md) · [known limitations](docs/house-studio-v2/known-limitations.md).

## Verification and release evidence

House Studio 2.0 was delivered through milestones HS-00 to HS-08. The committed [release test report](docs/house-studio-v2/test-evidence.md#hs-08-release-evidence) records the following final local verification against the production GitHub Pages subpath:

| Check | Recorded result |
| --- | --- |
| ESLint, TypeScript, production build and static export validation | Passed |
| Playwright Chromium | **49 passed in 1.9 minutes**, including all 10 original baseline cases |
| Responsive layouts | 320, 375, 768, 1024, 1440 and 1920 px; mobile touch emulation |
| Domain and interaction tests | Topology, dimensions, real openings, mesh changes, furniture, stairs, roofs, walkthrough, history and validation |
| Persistence and export | Reload, JSON round trip, error handling, SVG/PNG/PDF download and exact WhatsApp destination/message |
| Regression and accessibility | Original asset hashes, homepage comparison, direct route reload, reduced motion, keyboard interactions and WebGL fallback |
| Production dependency audit | Zero reported vulnerabilities at the release gate (not a continuing security guarantee) |

Published application revision: [`db7ebfe`](https://github.com/FRANKD-UX/phelembe-design-construction/commit/db7ebfe94028bcc406c1a0abc4ee80023beee8bf). [Successful GitHub Pages deployment](https://github.com/FRANKD-UX/phelembe-design-construction/actions/runs/50305178070). The manual deployment workflow runs lint, type checking, build and export validation; the 49-test result is from the committed local test evidence, not an Actions test job.

### Representative performance

The release profile used Chromium with SwiftShader software WebGL on Linux, an Intel Core i5-4570 and 14 GiB RAM, at 1440 × 900 against a local static export. The fixture contained three storeys, 21 rooms, 60 walls, 30 openings, 51 furniture objects, two stairs and one roof (8,808 triangles).

| Measurement | Recorded result |
| --- | ---: |
| Click to first custom drafting surface | 304.4 ms |
| Cold mesh preparation | 38.6 ms |
| Edit to updated 3D bounds in split view | 33.2 ms |
| Pure geometry build (median / p95) | 7.9 / 20.3 ms |
| Sustained orbit render callbacks | 24.7 fps |
| JS heap growth after five view cycles | 1.19 MiB |

These are fixture-specific observations, not physical display latency, network speed, GPU memory or a performance guarantee on other devices.

## Known limitations and scope

- House Studio produces conceptual visualisations, not certified drawings, structural calculations, BIM models, CAD solids or construction-ready plans. Areas are centre-line estimates and do not deduct stairwell voids.
- Eight storeys is a schema limit; the release performance fixture used three. Irregular pitched roofs fall back to flat geometry; arbitrary roof intersections are unsupported. Stairs are conceptual without regulatory clearance or railing assessment.
- Nested/overlapping named room layouts, general grouped transforms, furniture collision during walkthrough and animated door leaves are not supported. Furniture fit warnings use approximate rectangular bounds.
- Projects are saved to the current browser/origin and can be cleared; there is no cloud sync. Download a project file for a portable backup. GLB export is deferred, and WhatsApp attachments are manual.
- 3D requires WebGL 2; when unavailable the plan, portable project and 2D exports remain usable. 3D PNG is unavailable in that case. PDF has font/Unicode and tagging limitations.
- Chromium and touch emulation were tested; a physical-device and screen-reader audit and coverage across other browser engines remain future verification work.
- Wordmark and illustrative architectural photography are provisional pending authentic, licensed business material.

See the [full limitations record](docs/house-studio-v2/known-limitations.md) for additional details.

## Source and accuracy

User-supplied screenshot of the business's TikTok profile identifies the advertised services as house plans and construction of homes, Mbombela, Mpumalanga, and WhatsApp 072 089 0679. Profile: https://www.tiktok.com/@phelembearchitect.

All generated architectural visuals are fictional **illustrative concepts**, not authenticated Phelembe builds or client work. Public-facing examples must say "Design concepts" or "Illustrative concept" until licensed authentic project photography and drawings are obtained. The studio is conceptual, not structural engineering or approved construction documentation. The mockups also contain speculative service headings, logo treatment, email, social links, and project names; these are not verified business facts. Do not publish them as facts. Confirm the original logo, contact channels, precise service scope, and permissions for original imagery before publication.

## Asset use

- `design/`: approved North Star and supporting reference (never render these as a full webpage).
- `public/assets/`: individual, implementation-ready images organized by role.
- `docs/asset-manifest.json`: filenames, provenance, dimensions and suggested placements.
- `docs/implementation-brief.md`: boundaries and technical direction for local Codex development.
- `docs/image-prompts.md`: illustrative image generation prompts.

## Local review

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000/ for the homepage and http://localhost:3000/house-studio/ for Quick and Custom Design.

```sh
npx playwright install chromium
npm run lint
npm run typecheck
npm run build
npm run validate:export
npm test
```

To check the GitHub Pages paths, run the build, validator and tests with the same base path.

```sh
export NEXT_PUBLIC_BASE_PATH=/phelembe-design-construction
npm run build
npm run validate:export
npm test
npm run preview
```

The static preview is available at http://127.0.0.1:4173/phelembe-design-construction/. The GitHub Pages workflow is manual and should be run only after frontend approval.

To reproduce the representative desktop profile against that export:

```sh
HOUSE_STUDIO_PROFILE=1 npm test -- tests/release.spec.ts
```

## Frontend structure

- `app/page.tsx` composes the homepage. `components/hero.tsx` handles the two-layer reveal and `components/gallery.tsx` provides the reusable gallery and lightbox.
- `app/house-studio/page.tsx` loads the studio shell. `lib/house.ts` and `lib/studio/presets.ts` generate the guided concepts. `lib/studio/document.ts`, `topology.ts`, `commands.ts` and `mesh.ts` own the shared, versioned model and its derived geometry.
- `components/studio/` contains the lazy drafting workspace, numeric inspector, 3D viewport, walkthrough, project library and export controls. WebGL failure preserves the plan, project files and 2D exports.
- `app/globals.css` defines the design tokens and responsive layouts. `lib/site.ts` centralises contact links and asset paths.

## Asset inventory

Eight individual WebP assets are ready for frontend placement: the two matching hero layers, a House Studio feature, two service photographs and three example design concepts. These are AI-generated illustrations, not verified Phelembe photographs. No logo has been fabricated. 

