# Known limitations

- HS-03 includes the live procedural preview, split view, orthographic views, cutaway and exploded view. Multi-storey property controls, stairs, furniture and the browser project library are subsequent milestones.
- 3D wall cuts open the throughway and model jambs/head; free-swinging door leaves are not animated. When hiding the roof, ceilings are also hidden for interior visibility. The cutaway plane does not cap cut wall faces.
- Roof previews support pitched surfaces for rectangular outlines. Irregular roofs fall back to a flat surface without overhang and report the fallback; arbitrary roof intersections are not solved.
- Room resize scales its outline to the requested bounds. The room can reshape adjacent rooms through shared vertices; any invalid result is rejected. Duplicate room copies the outline, type and floor/ceiling finishes, offset east of the building. Opening and wall contents are not duplicated.
- Multiple selection supports deletion and compatible wall merge. There is no general grouped transform. Apart from vertex handles, room resizing and wall endpoint editing use the numeric inspector.
- Guided stairs in converted plans remain labeled spaces; the original has no stair geometry to convert. The decorative plinth and façade accents remain in the guided preview. Unguided wall joins and roofs are handled by the later procedural renderer.
- Nested or overlapping named room polygons are unsupported. A proposed junction that would split an opening is rejected, so the opening is preserved rather than truncated.
- Performance limits, supported roof and stair combinations and tested browser coverage must be recorded as those capabilities land.
- Geometry checks will be conceptual drafting checks. They do not establish building-regulation compliance or structural suitability.
