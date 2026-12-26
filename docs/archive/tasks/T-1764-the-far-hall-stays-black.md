# T-1764 — The second half of a cavern is never lit

**Closed:** 2026-12-26.

**Source:** [play-test 53](../../../reports/audits/2026-12-26-playtest-53.md), finding 4 · **Kind:** fault · **Severity:** medium · **Size:** S to M · **Needs:** nothing · **Status:** open

## What was seen

- Winter 23: cavern two is seen from a tunnel in the west. A golden grove, and a line that I will remember.
- Spring 21: my tunnel to a vault breaks into the same cavern's **eastern hall**, by mistake and far from any soldier. "Cavern 2 is open at (63,48,z12)." The picture stays black. One sees the tiles round each dwarf and no more, as in a mine, though it is a hall as large as the first.

![The dwarf in the great hall that nobody can see](../../../reports/audits/2026-12-26-playtest-53/8-the-dark-hall.webp)

I took it for a drawing fault for some days, and then never went back.

## Cause

`checkBreach()` (`src/systems/terrain/api.ts:548`) skips a cavern that is breached already: `if (cavern === 0 || this.cavernBreached[cavern - 1] === true) continue;`. `discoverCavern()` lights only the pocket that is joined to the first hole. Caverns have several pockets, and all but the first stay dark for good.

## What to do (own pick)

Go by the pocket and not by the cavern. A dug tile that meets undiscovered open cavern reveals that pocket. No second herald and no second waking, but a line of its own: "The second cavern goes on here: a hall we had not seen, by (63,48,z12)." The scout who comes back from it may name what he saw, as from the first. Those lines are too good to be heard once.

## How to reproduce

`A14-c2-open` in `out/t-playtest-53-saves/` is just after the breach, `A17-dark-hall` has dwarves in the hall.

## Done when

On a save before the breach the eastern hall is seen when it is opened. A test with two pockets.

## Decision

As proposed: "The second cavern goes on here: a hall we had not seen, by (63,48,z12).", an alert, for a hall of 160 tiles of the band or more, about 40 of floor; a smaller nook is seen without a line. The word of the scout stays once for each cavern: it is read from all that is seen of the cavern, so of the second hall it would mostly say the same again.
