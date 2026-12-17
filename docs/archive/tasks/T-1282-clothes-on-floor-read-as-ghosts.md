# T-1282 — Clothes lying on the ground stand up at a dwarf's size and read as ghosts

**Closed:** 2026-12-16, in 87cfb4533.

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 4) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

A shirt, tunic or pair of trousers on the floor is drawn upright and as big as a dwarf: pale, with arms or legs, standing on its tile. On Silverstair the clothes of the dead and the dropped clothes of the living lie by the surface wall and in the hearth hall, and each reads as a pale figure or a ghost standing among the dwarves (`reports/audits/2026-12-16-playtest-21/clothes-read-as-ghosts.webp`: two of them beside the wall at the surface; the shirt at the left of `hearth-light-diamonds.webp`, in the hearth hall).

Next to the skeletons of the unburied dead this is a little spooky and a little funny, but it is the wrong signal: a player scanning for creatures sees extra people, and the clothes look far more important than the barrels and bars around them.

## What to do

Mock-ups at zoom 2 and 3 in the hall and on the surface, then a pick:

- **A.** Clothes on the ground lie flat: the garment folded or crumpled on the floor, about half a dwarf's height, in its cloth colour, with a dark shadow under it.
- **B.** A, and a stack of clothes (a stockpile or a pile of several) shows as a folded pile.
- **C.** Keep it (log the ghosts in `docs/fun-features.md`).

## Spec

23 § Items (how worn goods are drawn on the ground), if the picture's description changes.

## Tests

Goldens with clothes on the ground, if a change is picked.

## Mock-ups

Rendered by the real game at 1920 × 1080 in graphics mode, zoom 1 to 3, from play-test 16's Silverstair save played on with master; the art's source patched as Vite loads it per option (mock-up code on branch `t-look-things-mockups`, not for master). Page: `reports/designs/2026-12-16-look-fixes-2.html`; PNGs: `out/t-look-things-shots/mockups/`. Scenes: the farm plot by the gate where clothes lie on the grass, zoom 1 to 3, and the hall, zoom 2 and 3.

- **Now:** garments drawn upright, front-on, at a dwarf's height: pale figures.
- **A · laid flat:** the garment's own picture laid on the floor's plane (turned a little, foreshortened, smaller), with a pixel of its side below. Pro: half the height, no longer stands; still reads as a tunic or trousers. Con: at zoom 1 a pale patch on the ground.
- **B · folded:** a folded square of cloth with fold lines (a collar notch, a waistband). Pro: tidy. Con: at zoom 1 to 2 the squares read as pale blocks or books, and the garment's kind is lost.

## Decision

**A** (orchestrator's pick, prepared here). Readability first: A lies low and keeps the garment's shape; B's squares read as blocks. A fits the art (it is the garment's own picture) and is cheaper (one rule for every upright garment). Done as a `strewn` picture, the state the items layer already draws for one item lying alone (as spent arrows), for eleven garments drawn upright as worn: breastplate, gambeson, greaves, leather jerkin, leggings, mail shirt, rune robe, scale shirt, scale skirt, trousers, tunic. Their `idle` stays upright, so the interface's icons do not change. Spec: 23 § Items.

## Progress

- 2026-12-16: mock-ups done; A implemented in `src/render/sprites/art/items-gear.ts` (`GEAR_LYING`, `laidFlat`); tests in `t1281-look-things.test.ts` (each lying picture at most three quarters of the upright height and wider than tall) and `t948-art-items-gear.test.ts` (the garments' states).
- 2026-12-16: goldens re-recorded after looking at each picture beside master's (see the commit); CI run 49973709525 green (unit 7281 passed, e2e 64 passed). Done on branch t-look-things.
