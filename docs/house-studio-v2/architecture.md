# House Studio 2.0 architecture

House Studio gains a drafting workspace for visitors whose residential concept goes beyond the guided presets. The B1 [approved reference](../../design/north-star-approved.webp) and [implementation brief](../implementation-brief.md) govern the warm material palette, typography and From Lines to Life storytelling. Architectural drafting controls belong inside House Studio; the homepage should not load them.

## HS-00 inventory and regression contracts

| Existing surface | Contract |
| --- | --- |
| `app/page.tsx`, `Hero`, `Gallery`, site header/footer | Preserve navigation, reduced-motion hero, lightbox, verified contact and unchanged public images. |
| `app/house-studio/page.tsx`, `HouseStudio` | Keep the exported `/house-studio/` route, all preset selectors, view labels, camera controls, fallback, and guided WhatsApp summary. Add mode selection here. |
| `lib/house.ts` | `HouseConfig` is the preset input; `houseModel` generates metre-based rectangular room layout and an overall rectangular envelope. Preserve preset room allocation when adapting it. |
| `FloorPlan`, `lib/house-geometry.ts`, `HouseViewport` | Existing SVG and Three.js consume the preset layout, but separately infer walls; some façade and partition openings exist only in 3D. Preserve guided composition and behaviour while moving editable geometry into a document. |
| `next.config.ts`, `lib/site.ts`, `.github/workflows/pages.yml` | Static export, trailing slash and configurable base path. The workflow is manual; asset paths and direct reloads must work under the Pages prefix. |

The preset renderer contains architectural accents and a display plinth; these should not become editable walls. Preset stairs are room labels today, with no explicit editable flight. Converting presets requires translating 3D apertures as well as the rectangular floor plan; splitting a legacy partition into multiple wall segments must not cut an opening through a junction. One narrow envelope remainder can be left unlabeled by the existing ground-floor layout; an envelope and a room schedule are distinct.

## Proposed module boundaries

```text
Preset settings ── generator ──┐
                              ▼
Drafting commands ─────> BuildingDocument <── validated local import
                              │
           ┌──────────────────┼──────────────────┐
           ▼                  ▼                  ▼
      SVG drafting       derived geometry    schedule, exports
                              │              and local library
                              ▼
                        Three.js adapter
                        / orbit / exploded / walkthrough
```

- A renderer-independent TypeScript domain should own document types, validation, version migration, topology and transactional history. The document stores integer millimetres (plan +X right/east, +Y down/south; elevation up). Three.js converts to metres as `(x, elevation, y)`. Angles and dimensionless ratios have their own units.
- Each level has a planar wall graph with shared vertices and canonical wall IDs. Dirty input is split at intersections and normalized in one transaction; wall-bound apertures are re-parented only when they fit completely on a resulting segment. Room boundaries resolve to a cycle in the wall graph; derived areas are measured at wall centre lines. Plan and mesh projections consume the same vertex and opening data.
- Derived geometry should use bounded 2D operations and deterministic triangulation, with explicit diagnostics for unsupported topology. Three.js is an adapter with its own resource ownership, camera and view transforms. Exploded views translate elements instead of inventing a second layout. Preserve camera state through edits, and use immutable level objects as cache keys where practical.
- Use component-owned history and ephemeral selection and view state for a single workspace. Geometry changes validate before becoming history entries. Incomplete designs can retain free wall segments and report diagnostics while impossible operations return an error.
- Keep the mode shell on the existing studio route; lazy-load the editing workspace and only mount its Three.js viewport when requested. Use SVG and native Pointer Events, with HTML property forms for accessible precision editing. Browser-only persistence and export modules initialize after a user interaction or component mount.

## Testing strategy

Retain existing Playwright regressions; add domain tests for graph integrity, conversion, geometry and history, and browser tests against the Pages export as workspace workflows land. Assert generated dimensions and aperture intervals directly. Capture comparable website screenshots. Measure load, geometry, response and rendering on a representative fixture before setting verified limits. Build, validate export and rerun regressions at each gate.

## HS-01 implementation

`lib/studio/document.ts` is the canonical v1 contract. The source floor of a stair is its parent level, and an opening offset is measured from the wall's start vertex. Room boundaries are closed implicitly, ordered by vertex ID references. Plan +Y maps to Three.js +Z, and positive shoelace area is clockwise on screen. Room schedules use wall-centre-line area in square metres. Material references are stable palette IDs.

`topology.ts` splits new walls and their neighbours at intersections. Existing walls take precedence in coincident stretches, keep their original ID on the first piece, and move attached openings to the new segment only when the aperture fits. Half-edge traversal finds enclosed boundaries; separately named overlapping or crossing polygons fail validation. `history.ts` holds up to 40 previous validated snapshots with structural sharing, and validation errors do not add history entries. `validation.ts` accepts only the version 1 shape, refuses unknown versions and fields, and writes JSON with stable object key order while preserving array order. There is no earlier on-disk schema to migrate.

`presets.ts` keeps the legacy room allocation as a generator input. Quick Design's SVG, structural meshes and exploded view now consume its `BuildingDocument`. Quick-specific decorative geometry is presentation-only. “Customise this floor plan” forks the same design into independent, editable local history; changing it does not change the guided controls.

## HS-02 drafting workspace

`CustomDesign` owns project history, active floor, tool and selection. `PlanEditor` converts pointer coordinates through the SVG screen transformation matrix; pan and pinch change the view box, never the document. While a vertex is being dragged, only a dashed ghost is drawn. A single validated transaction lands on release. Numeric HTML forms in `Inspector` and the drawing toolbox cover placement and properties without a pointer.

`commands.ts` applies room transforms to the referenced vertices, so neighboring rooms follow shared edges and attached openings stay on their walls. Invalid packing, crossings and apertures cause an atomic rejection with an announcement. Wall drawing normalizes the topology and discovers faces. Splitting an existing room retains its label on the largest face and labels newly enclosed areas separately; deleting a room label preserves the physical walls and deleting a wall removes only dependent room labels and apertures. Merge uses two selected collinear walls at an unbranched joint, with opening direction transformed if needed. Footprint is the sum of the detected closed faces; named room area comes from schedule boundaries.

## HS-03 procedural preview

`mesh.ts` emits finite position buffers grouped by architectural layer and material in level-local metres. Ear clipping triangulates concave closed faces; top and bottom wind in opposite directions. Adjacent wall ends share angular-sector miter corners; extremely acute or short corner joins are bounded by the segment reach. Along each wall the engine partitions horizontal space at aperture edges, then emits only solid vertical bands. Frames and glazing are separate geometry. The 3D adapter uploads the triangles to Three.js, computes normals and bounds, and transfers the level to its document elevation.

The viewport caches immutable level and roof inputs, batches geometry by segment category and material, preserves the camera through edits, and coalesces renders to at most one animation callback on demand. A CSS layout allows plan-only, 3D-only or split view; the WebGL module is loaded only when a preview is opened. In exploded view the level layers and roof covering are translated independently. In cutaway, a horizontal clipping plane follows the active floor. The plan, room schedule and quotation totals continue using the same document in all camera modes.

## HS-04 storeys, stairs and roofs

Floors have independent elevations, slab depths and ceilings, with an eight-floor validation cap. Duplicating a floor remaps its vertices, walls, rooms, openings and furniture to new IDs. Stair geometry is derived from the parent and destination elevations. The lower-flight centre, rotation, available run and landing size yield one or two flights plus a landing where required. The same footprints are checked against closed faces and crossing walls, drawn as treads or dashed well outlines in plan, and cut into the upper slab and finish. A source ceiling uses the same clearance. The opening algorithm triangulates the host and partitions convex pieces against each stair rectangle's half-planes, emitting only the exterior pieces. Invalid stairs stay editable and are omitted from solid geometry until their fit is restored.

Flat roofs use the enclosed projection; rectangular gable, shed and hip roofs derive their facets from the perimeter and pitch. Roof structure and covering are distinct meshes for exploded view. One whole-floor roof or individual sections on distinct rooms are supported per level. Separate sections omit overhang, and non-rectangular pitches fall back to flat geometry with a viewport note.

## HS-05 interiors

`catalogue.ts` defines 34 conceptual objects and reuses normalized primitives for frames, upholstered forms, shelves, fixtures and appliances. A document holds each object's catalogue identity, dimensions, centre, rotation and finish. One transform in `furniture.ts` maps both the SVG footprint and the 3D component polygons. The viewport batches the solids by floor and material. The inspector supports precise edits, palette or custom colour, duplication and deletion; drag is a single history transaction on pointer release. Placement checks compare rotated footprints against the enclosing face, wall footprints and other objects. Warnings remain attached to the objects, which are still editable and renderable.

## HS-06 walkthrough

The first-person engine builds a uniform spatial index of wall candidates from the same graph and apertures as the 3D mesh. Movement is subdivided into at most 55 mm steps (with wall sliding by axis), and the collision cylinder must fit through a floor-level door with jamb and head clearance. A support check uses enclosed floor polygons minus incoming stairwells, and the exact procedural stair treads, to choose a reachable elevation. Spawn uses a tested interior candidate on the selected floor and falls back to orbit when it cannot find one. First-person camera transform is separate from the design and has no persistence or network dependency.

Controls load on demand and attach to the focusable 3D canvas. Movement scheduling stops when keys are released or focus leaves; reduced-motion settings use deliberate steps instead of held-key animation. Mouse and touch drag change view direction, on-screen buttons cover movement and turning, and the normal orbit controls are restored on exit.

## HS-07 storage, exports and quotation

IndexedDB has `projects` (the canonical document plus a small derived plan thumbnail) and `preferences` (last-open ID). Each save writes both in one transaction. The editor restores after startup unless the visitor arrived from a new Quick Design conversion or already began editing. If storage fails, the active document remains editable and portable. No project data leaves the device during these operations.

The `.phelembe.json` file contains the validated v1 document directly. Imports check the 2 MB file limit, version, records, text, numbers, entity counts, relationships and geometry without executing content. SVG export serializes the same SVG drafting layers; PNG is rasterized locally from the SVG. 3D PNG uses the actual viewport on demand or a short-lived, detached Three.js canvas for preset views. Both render and capture in one call without permanently retaining the framebuffer. The A4 PDF combines a locally rendered exterior, plan sheets, schedule, details, notes and disclaimer. It still exports a complete 2D pack without WebGL. The quotation is composed locally from a shared project summary, exposed as editable text and sent to the confirmed `wa.me` link only on user action; attachments are manual.

## Release verification design

The release fixture creates three storeys and 21 rooms with adjoining walls, plus 30 openings, 51 furniture objects, two linked stairs, and a roof. Tests run on a local static Pages export. They exercise real mouse, touch and keyboard events; check wall and stair apertures in geometry; run exact project round trips; and read downloaded file signatures. The browser profile samples only locally generated data, including actual viewport draw callbacks, uncompressed JavaScript payloads selected by browser resource requests, and garbage-collected JS heap across five viewport cycles. It does not measure GPU memory or network throughput.

Performance choices are deliberately simple: cache unchanged level/roof inputs, memoize the SVG plan during drag, draft with a lightweight SVG ghost until release, batch varied furniture and wall geometry by material, cap device pixel ratio, lower raster resolution and suppress shadows during orbit, and stop rendering while idle. No geometry worker or instanced rendering is needed for the verified workload; separately profile larger models before changing these choices.
