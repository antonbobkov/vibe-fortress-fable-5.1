# T-1285 — Iron bars read as lumps of coal

**Closed:** 2026-12-16, in 87cfb4533.

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 7) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

A bar (`bar` in `src/render/sprites/art/items-goods.ts`, about line 724) is one trapezoid ingot drawn in greys and tinted by its metal. Iron's palette colour is dark, so a stack of iron bars on a stockpile is a dark grey-black lump with no shine: at zoom 3 it reads as coal or a rock (`reports/audits/2026-12-16-playtest-21/iron-bars-as-coal.webp`, hover: "4 iron bar"). Beside it, the linen bandages read as grey pipes or hooks. Silverstair keeps 43 bars, so a metal stockpile is a field of coal.

Bars are the forge's goal; they should read as worked metal at a glance.

## What to do

Mock-ups of a bar stockpile (iron, copper, gold, steel) at zoom 2 and 3, then a pick:

- **A.** A bright metallic top edge and a specular glint on the ingot that the material tint does not darken (kept out of the tint as an accent, as 23 § Materials are tints allows).
- **B.** A, and a stack of two or three ingots for a stack of bars.
- **C.** Keep it.

Bandages could be a rolled bandage in the same pass, if picked.

## Spec

23 § The sprite atlas (the bar's accent), if A or B is picked.

## Tests

Goldens with bars, if a change is picked.

## Mock-ups

Rendered by the real game at 1920 × 1080 in graphics mode, zoom 1 to 3, from play-test 16's Silverstair save played on with master; the art's source patched as Vite loads it per option (mock-up code on branch `t-look-things-mockups`, not for master). Page: `reports/designs/2026-12-16-look-fixes-2.html`; PNGs: `out/t-look-things-shots/mockups/`. Scene: the hall's bar stockpile with its bars set to a mix of metals (iron, copper, gold, steel, silver, bronze, tin), zoom 1 to 3.

- **Now:** dark lumps; a stack of iron reads as coal.
- **A · a rim and a glint:** a pale rim along each ingot's lit top edge and a white glint at its left end, in their own colours (the accent layer, out of the material's tint), so they shine on any metal. Pro: cheap. Con: on the old stack of six small ingots the rims break into speckles.
- **B · A, darker sides, three ingots:** as A, with the sides a step darker than the top, a longer ingot, and a stack of three ingots lying the same way, two and one on them. Pro: each ingot carries a rim and a glint; reads as cast bars for every metal, iron included. Con: a stack shows three bars, not six.

## Decision

**B** (orchestrator's pick, prepared here). Readability first: B's bars read as metal at every zoom and in every metal; A speckles on the stack. Fits the goods' ray-cast art (the rim is found from its normals), and costs a rim pass and the pile's drawing. Bandages (the optional extra: they read as grey pipes) are left for their own mock-ups, in `docs/work/T-1307-bandages-read-as-pipes.md`. Spec: 23 § Items (a bar) and § The sprite atlas (the accent list).

## Progress

- 2026-12-16: mock-ups done; B implemented in `src/render/sprites/art/items-goods.ts` (`metalRim`, the `bar` row and pile); test in `t1281-look-things.test.ts` (`item:bar`, `pile:bar` and `item-cat:bar` have pale accent pixels).
- 2026-12-16: goldens re-recorded after looking at each picture beside master's (see the commit); CI run 49973709525 green (unit 7281 passed, e2e 64 passed). Done on branch t-look-things.
