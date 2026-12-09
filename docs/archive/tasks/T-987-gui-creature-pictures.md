# T-987 — The creature view's skill pips, body outline and paper doll

**Closed:** 2026-12-09, in d63afb6e.

**Source:** [T-960's work file](T-960-gui-creature-view.md) · **Size:** M · **Needs:** T-960, T-956 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-960 asked for skills with level pips, health on a body outline and the gear as a paper doll. It drew the creature view in graphics mode only through T-957's existing marks (D-256, the cell route), so three of those pictures are simpler than the mock's (`docs/mockups/graphical-ui/dwarf-after.png`):

- **Level pips.** No mark draws pips, and a skill's row has no free cells for them: at 34 columns, "Animal training 12 (Talented)" already pushes its progress bar past the row's end. The level stays a number, and only the progress is a brass bar.
- **Body outline.** No mark draws a picture with a tone for each part. Each part's line has a bar that is good from half its hit points and bad below.
- **Paper doll.** The held and worn items are a strip of one-cell icons over the Equipment line, not slots on a figure. The icons are plinths showing the item's glyph until the atlas's interface icons (T-956) are drawn there.

## What to do

- A mark, or an extension of `bar`, for level pips, in `ui/ui-marks.ts` and `ui/graphical/widgets.ts`. Decide where the pips go so that the skill's level number, tier and progress all stay in the row's cells or its tooltip.
- A body outline picture of the creature's body plan, with each part toned by its hit points. It can be a `body:` sprite that the painter tints part by part, or a mark kind of its own. Put it beside the Health section's part lines, which stay where they are.
- The held and worn icons laid out by slot (hand, shield, head, body, arms, legs, feet), as in the mock. Each icon keeps its item's name in its tooltip and opens the item's view as the name's link does.
- Say how each is drawn in 24 § Graphical interface › Graphical layouts.

## Tests

Unit: T-960's fact test (`test/unit/ui/graphical/t960-creature-view.test.ts`) still passes. The new marks stand where the test says. Picture golden `iso/gui-dwarf` is rewritten with `npm run golden:update`.

## Gates

lint, typecheck, docs:check, strings:check; `npx vitest run test/unit/ui test/golden`; every file under `test/golden/render/` byte-identical. No sweep.

## Decisions

- **Pips are a `bar` with `pips`** (`ui-marks.ts`, drawn by `widgets.ts`'s `drawPips`): `SKILL_MAX_LEVEL` pips, the levels held lit brass and the next one filled in a dimmer brass by the progress toward it. A skill row had no room for them beside its words at sidebar width, so in graphics mode a skill takes two rows: its line without the meter (icon, name, level number, tier), then the pips over `SKILL_PIP_COLS` (10) cells from the third column, and what the skill makes after them. The progress is in both rows' tooltip ("25% of the way to level 13", `ui.look.skill.progress`).
- **The body outline is a `body` mark** drawn by `ui/graphical/body-outline.ts`: one figure per body plan (the seven of `bodyPlans`) as part rectangles on a design grid, scaled by a whole number of pixels. It is marked row by row (`at` of `of`), so the Look view's scrolling draws only its rows in view. It stands at the right of the Health section over at most `BODY_OUTLINE_ROWS` (7) rows, `BODY_OUTLINE_COLS` (4) cells wide at most, as the widest unwrapped line of the section leaves; the section's lines are drawn through a narrower pen (`narrowPen` in `look.ts`), so nothing runs under it. Tone: green while whole, amber at half, red below; a destroyed part an empty socket.
- **The paper doll is slot rows** (as in the mock), two slots to a row where the view is wide enough: sockets then the slot's name (`ui.look.gear.<slot>`). An empty slot is an `icon:slot/<slot>` socket (a plinth until it has a picture) and a dim name. An icon's click opens its item only when the view's links are clickable (`sink.open`), so T-960's count of clicks in a view drawn without a way to open is unchanged.
- T-960's gear test now leaves out the doll's empty sockets (`icon:slot/`), which hold no item.
