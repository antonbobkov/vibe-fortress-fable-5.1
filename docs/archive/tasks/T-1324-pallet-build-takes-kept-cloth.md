# T-1324 — A cloth pallet's build takes the cloth kept for wounds

**Closed:** 2026-12-17, in 69a4a9408.

**Source:** play-test 23 (`reports/audits/2026-12-17-playtest-23.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-778 decided that a workshop order does not take the cloth the fortress keeps for dressings (12 § Cloth kept for dressings): ten while there is no hospital. The Bed ×4 order respected it all game: "Bed · cloth kept for wounds (5)" (`reports/audits/2026-12-17-playtest-23/furniture-list.webp` shows the build list I was in).

Building placement does not keep it. On Day 10 of Summer, in Build › Furniture, I picked "Cloth pallet" by mistake (after a mouse-wheel scroll the keyboard cursor was not where the list showed it; I meant Table) and placed two in the hall. A new player may well pick it on purpose, as a bed that needs no wood. The pallet's inputs are `cloth|wool_raw` × 2 (`src/content/buildings.json`, `pallet`), and the builds took four of the embark's five linen (Cloth 5 → 1, then 0). Nothing warned at placement: no "takes cloth kept for wounds", and no confirm.

On Autumn 7, 8 and 9 boars wounded Oddny Elkeye, Gerd Bronzehall and Baldr Runeward. Each alert said "is bleeding and there is no bandage or cloth: buy them from a caravan, or weave cloth at a loom". All three bled to death (`bled-to-death.webp`). The code confirms it: `cloth_kept` is checked in `src/systems/workshops/` and `src/systems/health/`, not in `src/systems/buildings/build.ts`.

## What to do

- A build's cloth input follows the same rule as an order's: the build claims cloth only while the dressings left after it are at least the kept count. An input with another choice takes it (the pallet's raw wool). Otherwise the build waits, and its line in Jobs reads "cloth kept for wounds".
- The build list's row for a type with a cloth input shows "· cloth kept for wounds" when it would wait. This is the same note the order picker shows.
- Check the other build inputs that may be cloth (bedding, anything matching `cloth`).

## Spec

- `docs/02-systems/14-buildings-and-rooms.md` § Placement, step 2 (materials): add a cross-reference to 12 § Cloth kept for dressings.
- `docs/02-systems/12-workshops-and-professions.md` § Cloth kept for dressings: say that builds keep it too.
- `docs/04-implementation/ui-screens/panels.md` § Build (the row note).

## Tests

- A unit test: five cloth, no hospital, place a cloth pallet. The build job does not claim cloth, and its blocked reason is `cloth_kept`. With raw wool in stock, it takes the wool.

## Decision

A build keeps the cloth kept for wounds as a workshop order does (12 § Cloth kept for dressings, 14 § Placement 2). While taking the cloth would leave less than the kept supply, the build's cloth input narrows to the other types it accepts (raw wool for a pallet) or to nothing; the job carries `clothKept`, its Jobs line reads "cloth kept for wounds (n)", and it is checked again each pass: an idle one whose cloth is now spare is cancelled and made again, taking the cloth. The build list's row reads "(cloth kept for wounds)" before it is placed. Today only the pallet has a cloth input.

## Progress

Done on branch t-newplayer-fixes: src/systems/buildings/build.ts, Jobs line, build row, spec 12/14, fortress-screen.md, test/unit/buildings/t1324-pallet-cloth-kept.test.ts.
