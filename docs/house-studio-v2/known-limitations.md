# Known limitations

- HS-01 opens blank and converted projects and supports room renaming and undo/redo. Drafting tools, a general-purpose Custom 3D renderer and project storage are subsequent milestones.
- Guided stairs in converted plans remain labeled spaces; the original has no stair geometry to convert. The decorative plinth and façade accents remain in the guided preview. Unguided wall joins and roofs are handled by the later procedural renderer.
- Nested or overlapping named room polygons are unsupported. A proposed junction that would split an opening is rejected, so the opening is preserved rather than truncated.
- Performance limits, supported roof and stair combinations and tested browser coverage must be recorded as those capabilities land.
- Geometry checks will be conceptual drafting checks. They do not establish building-regulation compliance or structural suitability.
