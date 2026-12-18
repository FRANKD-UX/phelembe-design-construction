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
