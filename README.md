# Phelembe Design & Construction

**100 Websites Challenge — Website 006**  
**North Star:** From Lines to Life / B1 — Cinematic Architecture (warm palette)

A static Next.js frontend for an independent website concept. The approved design is [design/north-star-approved.webp](design/north-star-approved.webp); [design/north-star-variant.webp](design/north-star-variant.webp) is a supporting reference, not a substitute for the approved mockup.

## Design direction

The hero should read like an architectural advertisement: a single building transforms from clean architectural linework to a completed home. Warm ivory, burgundy, earth brown and sandstone evoke plaster, brick and natural materials; charcoal provides typographic contrast. The revised palette deliberately avoids neon cyan, futuristic glow and gratuitous gradients. Use editorial serif headings with modern, accessible body typography.

The site presents house plans and residential construction, then leads visitors toward a consultation. House Studio preserves the B1 guided configurator and adds a browser-based drafting workspace. The home and gallery keep the original editorial composition and imagery.

## House Studio 2.0

- **Quick Design:** preview a configurable two- to five-bedroom concept in plan, 3D or exploded view. **Customise this floor plan** copies that design into an editable project.
- **Custom Design:** start blank, use the template, or import a `.phelembe.json` project. Draw rooms and free-angle walls, place doors/windows, edit millimetre dimensions, add floors and stairs, configure roof sections, and furnish the plan. Plan, split and 3D views use the same document. Use **Enter walkthrough** in 3D to explore a clear interior.
- **Keep and share a concept:** the browser autosaves to IndexedDB on the current device. Download the project file for a portable backup, or export SVG/PNG plans, PNG views and an A4 PDF. Review the structured quotation before opening WhatsApp, then attach the downloaded file manually.

No runtime AI, API keys, rendering service, backend or cloud storage is required. The geometry is procedural TypeScript with Three.js as its rendering adapter. Designs are conceptual visualisations; they are not certified architectural drawings, structural designs or approved construction plans.

Engineering documentation: [architecture](docs/house-studio-v2/architecture.md), [decisions](docs/house-studio-v2/decisions.md), [milestones](docs/house-studio-v2/milestones.md), [test evidence](docs/house-studio-v2/test-evidence.md), and [known limitations](docs/house-studio-v2/known-limitations.md).

## Source and accuracy

User-supplied screenshot of the business's TikTok profile identifies the advertised services as house plans and construction of homes, Mbombela, Mpumalanga, and WhatsApp 072 089 0679. Profile: https://www.tiktok.com/@phelembearchitect.

All generated architectural visuals are fictional **illustrative concepts**, not authenticated Phelembe builds or client work. Public-facing examples must say "Design concepts" or "Illustrative concept" until licensed authentic project photography and drawings are obtained. The studio is conceptual, not structural engineering or approved construction documentation. The mockups also contain speculative service headings, logo treatment, email, social links, and project names; these are not verified business facts. Do not publish them as facts. Confirm the original logo, contact channels, precise service scope, and permissions for original imagery before publication.

## Asset use

- `design/`: approved North Star and supporting reference (never render these as a full webpage).
- `public/assets/`: individual, implementation-ready images organized by role.
- `docs/asset-manifest.json`: filenames, provenance, dimensions and suggested placements.
- `docs/implementation-brief.md`: boundaries and technical direction for local Codex development.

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

## Asset preview

![Illustrative hero residence, finished stage](public/assets/hero/finished-residence.webp)

Eight individual WebP assets are ready for frontend placement: the two matching hero layers, a House Studio feature, two service photographs and three example design concepts. These are AI-generated illustrations, not verified Phelembe photographs. No logo has been fabricated. 
