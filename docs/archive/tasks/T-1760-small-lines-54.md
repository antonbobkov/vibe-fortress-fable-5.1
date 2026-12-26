# T-1760 — Small lines from play-test 54

**Closed:** 2026-12-26.

**Source:** [play-test 54](../../../reports/audits/2026-12-26-playtest-54.md), finding 8 · **Kind:** faults and wishes, small · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

1. **"You asked for these" stands on the rope and not on the cow.** I had asked the Hillfolk for cow, sheep, chicken and rope. Two summers running they brought all four, and only the rope was marked. `src/ui/screens/trade_session.ts:505` compares the item, and a cow comes as a cage. Save `p27-hillfolk`.
2. **A plate under a log is hard to find.** Look on a tile with one log and a pressure plate opens the log. The way on is [h], and then the plate. A building should come before a log.
3. **"No recipe matches "cage"."** The list below it says "Cage · opens with Animal keeping". Enter should say that instead.
4. **The lever's last sentence is cut**: "Those out of step are first all »" (`ui.building.pull_help`). What is cut is the rule that a lever with two gates turns on.
5. **A plate works the wrong way round** if the gate was open when the two were linked: it opens when nobody stands there. One pull of a lever on the same gate mends it, and that is a pleasure to find. The plate could say which it does: "Trodden on: opens. Left: shuts."
6. **Stairs cannot be hung from above.** From a stair in the roof of the cavern: "needs a floor over open space, or open space over stairs", which is true of building upward only. Say that: "build it from below".
7. **A hole into the cavern** made by a water shaft had no line. The stair two seasons later had two, and good ones.
8. **An unlinked plate or lever and an empty mechanism shelf.** "To be linked" stood for weeks. It could say "needs a mechanism: 0 free".

## Done when

Each is mended or struck from this list with a reason.

## Decision

- 1, 3, 4, 5, 6 and 8 are mended. 2 is mended with the depot's quick goods: a door, a hatch, a lever and a plate open before the goods that lie on them.
- 4 is said in one sentence that fits: "A pull turns all that is linked. If out of step, the first pull raises, locks or opens all."
- 7 is struck. The cavern had been seen, and told, before this play-test began (`p00` has it breached). A hole that only water can use tells nothing new, and the line of the stair comes when somebody can walk in.
