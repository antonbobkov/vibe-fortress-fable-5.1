# T-1737 — The humming mace hums over a thief who lies senseless in the snow

**Source:** [play-test 51](../../reports/audits/2026-12-26-playtest-51.md), finding 6 · **Kind:** fault, wallpaper · **Severity:** low, but it spoils the best item of the game · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

"Frosteye is humming in Dagny Copperspark's keeping. Something is hiding." The first times it was the best line of the year: seven hours later a thief ran off with a mail shirt, and nine hours after the second an ambush was sprung.

On Winter 14 of Year 8: "The thief lies unconscious, and has taken nothing away." From then on the mace hummed every night until I stopped, on Spring 5: some eighteen times. When a new horde came I no longer read it.

Save `c21-wi28y8-horde157`: two thieves lie at (31,43,z32) and (24,46,z32), unconscious and left behind, still `stealthed` and not `spotted`.

## Cause

`somethingHides` in `src/systems/threats/hum.ts` asks for `stealthed`, not `spotted` and alive. A foe that lies senseless keeps both. `leftBehindThink` (`src/systems/threats/ai.ts:651`) lets it lie for as long as it is senseless, and in a land of snow that is all winter.

## What to do

- A foe that is senseless hides from nobody: leave it out of `somethingHides`. The same may be right for whatever else counts hidden foes.
- Hum once for each foe, not once a day for the same.
- Those left behind in the frost for weeks should die of it, or be found: "Two thieves lie under the snow by the west road. They came for the axe."

## Done when

In save `c21` the mace is silent, and it hums for the next thief who comes.
