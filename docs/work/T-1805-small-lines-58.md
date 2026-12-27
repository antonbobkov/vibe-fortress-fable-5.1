# T-1805 — Small lines from play-test 58

**Source:** [play-test 58](../../reports/audits/2026-12-27-playtest-58.md), finding 8 · **Kind:** small · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

1. **The wish's `[p]`.** "[p] places it" opens the build list, and the view stays where it was: "Table · blocked: needs a floor". Pick: the view goes to the room that the wish is about. `placeWish` in `src/ui/screens/fortress.ts` knows the piece and not the place.
2. **"║ slow".** With the game paused and the machine busy the status row says "slow" in place of "paused" (`src/ui/status.ts`, `loadShedding`). Pick: paused is paused.
3. **"Not enclosed: 7 open border tiles"** for a hearth hall. The map marks them for a room that is selected, and I did not find them from the wish. Pick: a key in that line, or in the wish, that goes to the first.
4. **Advice to an all but dead hall.** With one dwarf alive: "no one else has Medicine enabled: turn it on", seven times, and "No one has mining enabled". Pick: silence when there is nobody to turn it on for.
5. **"… had to give ground: the goblin archer strikes from where nobody in the squad can strike back"**, for each squad and again in each fight. Pick: once a raid.
6. **A coffin that cannot be reached** behind another coffin is told again and again. Pick: once, then weekly, as the burial line is.
7. **Standing down.** After the alarm each squad must be sent back to its drill by hand. Pick: `[m] [1]` puts them back to what they did before it.
8. **Slaughter** goes one animal at a time. Pick: the herd's row takes a number.
9. **The king under the hill.** "14 levels below our hearth, with his weapons by him." There is a cavern at that depth, and no hint of a direction. Pick: a side of the sky, or a mark on that level as the "mark on the map" gives.
