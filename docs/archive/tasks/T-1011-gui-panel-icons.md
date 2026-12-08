# T-1011 — Graphics: the panels show the icons the art has (tabs, tools, overlays, skills, zones)

**Closed:** 2026-12-08, in dd3a08b0.

**Source:** [T-956's work file](T-956-art-ui-icons.md) · **Size:** S · **Needs:** T-956 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-956 draws `icon:panel/<id>`, `icon:tool/<id>`, `icon:overlay/<id>`, `icon:skill/<id>` and `icon:zone/<id>`, and the painter draws any icon mark from the atlas, but no panel records those marks yet: `ui/widgets/tabs.ts` records its tab marks with no `icon`, and the Designate, Overlays, Zones and creature-view skill rows put no icon before their rows (24 § Graphical interface › Graphical layouts: "put an icon before a row (a labor, a skill, an item, a zone, a tool, a weapon)"). The tab mark's `icon` is not drawn by `drawTab` either.

## What to do

- `drawTab` draws its `icon` (the atlas's frame, as an icon mark is drawn) at the tab's left.
- In graphics mode the Designate panel's rows, the overlay list, the Zones panel's type rows and the skills in the creature view start with their icons, the glyph layout untouched.

## Tests

Unit per panel: the icon mark is recorded before its row in graphics mode and not in glyph mode. Picture goldens that show those panels move.
