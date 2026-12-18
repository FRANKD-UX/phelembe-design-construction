# Implementation brief — B1 Cinematic Architecture

## North Star
Use design/north-star-approved.webp as the primary visual reference. The revised warm palette is intentional; preserve its editorial hierarchy and cohesive architecture storytelling, not a literal screenshot UI. Supporting reference is design/north-star-variant.webp.

## Approximate design tokens
- Warm ivory #F3EDE5 (page base)
- Burgundy #70191D (primary actions / accents)
- Earth brown #483729 (process strip / warm surfaces)
- Sandstone #B9A58E (secondary surfaces)
- Charcoal #242424 (body text)
- WhatsApp green only for WhatsApp actions.

## Scope
- Home: cinematic hero, design-to-build process, verified service offerings, studio feature, clearly labelled concept gallery, consultation CTA.
- Architecture and Construction: verified facts only; details such as approvals, renovations and project management require confirmation.
- House Studio: actual interactive 3D configuration, conceptual floor plan and exploded views, wired controls, accessible keyboard navigation and a meaningful reduced-motion/static fallback; quote handoff through WhatsApp.
- Projects: do not claim illustrative concepts are real projects. Use original authorized business images when available.
- Contact: WhatsApp +27720890679, area Mbombela, Mpumalanga and TikTok @phelembearchitect based on supplied profile. Do not use mockup email or unverified Instagram/Facebook links.

## Engineering
- Local Next.js static export, GitHub Pages-compatible relative asset paths, responsive layout.
- Keep all text and controls live in HTML; never use a mockup as a screenshot-based webpage.
- Lazy-load 3D and below-fold large imagery. Responsive image renditions as practical.
- Respect prefers-reduced-motion; include pause/play and static fallback. Ensure hero readable at mobile sizes.
- The intended blueprint-to-home transformation should use one camera-matched composition. If generated stages do not align, use a controlled clipping/reveal over an aligned image or model rather than a jarring slideshow.
- Test responsive layouts, navigation, contrast/keyboard accessibility, gallery, studio controls, all WhatsApp links and asset paths. Do not deploy before review.

## Asset provenance
Generated images are fictional concept illustrations. Never attach precise project dimensions, completion dates, client names or job locations to them. No authentic full-resolution logo or portfolio photos were supplied; use a temporary plain text wordmark and replace it after business approval. Do not use any guessed email address. 
