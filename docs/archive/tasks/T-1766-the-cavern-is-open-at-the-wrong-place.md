# T-1766 — "Cavern 1 is open" is said of a hole in the roof, and stays after it is shut

**Closed:** 2026-12-26.

**Source:** [play-test 53](../../../reports/audits/2026-12-26-playtest-53.md), finding 6 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing; near T-1760, item 7 · **Status:** done

## What was seen

- **Summer 2, Year 2.** My guard room met a natural chimney of the cavern, three levels above its floor. "Cavern 1 is open at (27,42,z20). What lives there can walk in", and the hint to hang a door. Nothing can walk up a chimney. Threats, at the same moment: "none can reach the halls".
- **Summer 19.** I cut the real way in, at the level of the floor, (21,42,z17). **Not one line.** The one warning was spent.
- **Autumn 8, Year 3.** Both ways walled up and floored over. Threats still says "1: open at (27,42,z20)". Help says "A wall closes the way again", and nothing ever tells that it has.

## Cause

- `checkBreach()` (`src/systems/terrain/api.ts:548`) asks `walksInto()`, which is content with a single step onto any tile of the cavern: here a ledge of the chimney. The cavern then counts as open and is not watched (`cavernWatch`), so `CavernOpened` can never come.
- `cavernOpen()` (`api.ts:672`) means "no longer watched" and cannot turn back. Threats prints the first tile the UI ever saw (`UiState.breaches`; `src/ui/panels/threats.ts:518`).
- T-1600 decided that a way walled up again is not told. I would change that for the panel, not for the log.

## What to do (own pick)

- Open means: from the hall a walker comes to the cavern's **ground**, as `cavernEntered()` already tests it once an hour. A ledge that leads nowhere is "seen".
- Threats asks the same question now and not once: "1: open at (21,42,z17)", or "1: shut. 13 monsters below". The panel then answers the one thing that he who has built a wall wants to know.

## How to reproduce

`A02-before-breakin` (one dig from the real way in), `A21-sealed`, all in `out/t-playtest-53-saves/`.

## Done when

The line comes at the real door on `A02`, and Threats says shut on `A21`.

## Decision

Done, as picked, with these edges:

- **Ground** is a floor under the cavern's band with its air over it, of a walk that holds 20 such tiles or more. A shelf and a nook between two walls are sights. **The hall** is the walk most of the dwarves stand on, so a dwarf locked out below does not keep a shut cavern open.
- **Threats** asks each time it draws: "1: open at (21,42,z17)" (a click goes there), "1: shut", "1: seen at …, not open". Under a shut one, in the alert colour, "6 dwarves are cut off on the far side.": `A21` has six of them, which nobody had told the player.
- **The log** tells the first way in, and again when a pick opens a cavern that had been shut. A wall, a wall taken down and a bridge lowered are the panel's alone.
- A door does not shut a cavern in the panel (the labels do not know doors), though it holds back all that lives there but a troll. T-1762 says so in Help.
- **On the saves:** `A02`, the last tile dug: "Cavern 1 is open at (21,42,z17)". `A21`: "1: shut", "2: shut". `W02` "1: open at (83,50,z17)". `A14`: cavern three is shut since the magma ran over the ground by its stair. It is.
- Tests: `test/unit/terrain/t1600-second-way-in.test.ts` (a shelf, the way in, a wall, a second way in), t1459, playtest35 and t786 with caverns of the shape worldgen makes.
