# Decisions

- **HS-00: preserve the site and deployment.** Work locally from the verified `main` revision. Keep static Pages export and the manual workflow. No backend, credentials, hosted design storage or runtime AI inference.
- **Use existing dependencies first.** Reuse Three.js (MIT) and OrbitControls rather than installing React Three Fiber. Use React state before adding Zustand; use SVG and Pointer Events before adding Konva. Use a narrow runtime schema and IndexedDB directly before considering Zod or Dexie. Evaluate polygon and PDF libraries at the specific geometry and export gates, then record licence, alternatives and measured bundle impact. HS-00 introduces zero dependency or runtime bytes.
- **Keep geometry independent of rendering.** TypeScript geometry routines accept document data and return derived features, so shape and dimensional correctness can be tested without WebGL. Three.js owns material, GPU and camera resources only.
