# Phelembe Design & Construction

**100 Websites Challenge — Website 006**  
**North Star:** From Lines to Life / B1 — Cinematic Architecture (warm palette)

A static Next.js frontend for an independent website concept. The approved design is [design/north-star-approved.webp](design/north-star-approved.webp); [design/north-star-variant.webp](design/north-star-variant.webp) is a supporting reference, not a substitute for the approved mockup.

## Design direction

The hero should read like an architectural advertisement: a single building transforms from clean architectural linework to a completed home. Warm ivory, burgundy, earth brown and sandstone evoke plaster, brick and natural materials; charcoal provides typographic contrast. The revised palette deliberately avoids neon cyan, futuristic glow and gratuitous gradients. Use editorial serif headings with modern, accessible body typography.

The site should present house plans and residential construction, then lead visitors toward a consultation. The House Studio uses a shared layout model for the interactive Three.js house, conceptual floor plan and exploded view. Text, navigation and configuration controls are rendered in HTML.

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

Open http://localhost:3000 for the homepage and http://localhost:3000/house-studio/ for the configurator.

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

## Frontend structure

- `app/page.tsx` composes the homepage. `components/hero.tsx` handles the two-layer reveal and `components/gallery.tsx` provides the reusable gallery and lightbox.
- `app/house-studio/page.tsx` loads the configurator. `lib/house.ts` defines the shared configuration and room layout. The SVG floor plan and Three.js model consume the same layout.
- `lib/house-geometry.ts` builds the house and exploded assembly. The browser loads Three.js on the Studio route, where the floor plan and promotional image remain available on devices without WebGL.
- `app/globals.css` defines the design tokens and responsive layouts. `lib/site.ts` centralises contact links and asset paths.

## Asset preview

![Illustrative hero residence, finished stage](public/assets/hero/finished-residence.webp)

Eight individual WebP assets are ready for frontend placement: the two matching hero layers, a House Studio feature, two service photographs and three example design concepts. These are AI-generated illustrations, not verified Phelembe photographs. No logo has been fabricated. 
