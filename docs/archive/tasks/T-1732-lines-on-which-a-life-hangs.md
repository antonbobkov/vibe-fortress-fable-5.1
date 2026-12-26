# T-1732 — Lines on which a life hangs go by like any other

**Closed:** 2026-12-26.

**Source:** [play-test 50](../../../reports/audits/2026-12-26-playtest-50.md), finding 6 · **Kind:** idea · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Three times in three years a line asked me for one key, and somebody died because I read it late. The clock ran on each time.

1. **"Halvar Runehelm (Warden) is wounded and shut outside, at (46,54,z30): [m] [1] opens Door #1 for them."** An excellent line, and an alert like "Drink is running low". He bled to death on the step ten hours later.
2. **"A stranger stands at the door in the snow: Ysolde, a farmer of the Wildwood. Shall they come in?"** One alert, one day. "Nobody has answered the door. Ysolde goes on into the snow." In spring: "The snow is off the road, and Ysolde was under it. It had been a long way to the next door." That is among the best things in the game, and I had never seen the question.
3. **"An ambush has been sprung!"** It does not say on whom or where; the next line, "Halvar Runehelm is fighting 2 goblin archers and a goblin warrior", is the only sign. It was my raiding party, laden, an hour after they were back in the valley and forty tiles from the door. I gave the order that had been right for the hall, everybody to their posts, and so called the fighters away from the fight. Three died.

## Cause

1. `shutOutAlert` in `src/ui/announcements.ts` (key `announce.shut_out.wounded`).
3. `announce.ambush_sprung` in `src/ui/strings.ts` has no fields.

## What to do (own pick)

1. The wounded shut out: a danger line, which stops the clock. Once for each dwarf.
2. The stranger: the clock stops once, as for any question that only the player can answer. If that is too much, a second line at nightfall.
3. Say who and where: "An ambush has been sprung on our raiders, coming home, at (52,38,z30)!" and "on Ketil Forgeroot, at the farm".

Keep the ending in the snow for whoever says no.

## Done when

None of the three can be missed at the highest speed.

## Decision

- **The wounded shut out** are a danger line: it stops the clock (auto-pause on danger), holds the strip and goes there. Once for each dwarf until it has a way home again. It now also comes for a dwarf that was told of as shut out unhurt and is wounded later: before, the first line used up the second, whoever he was.
- **The stranger's knock** stays an alert, and stops the clock, holds the strip and shows the door while either auto-pause setting is on, as the first sight of a cavern does. No second line at nightfall.
- **An ambush** names the dwarf nearest the raider that was seen, within 12 tiles (`AMBUSH_ON_TILES`), and the zone he stands in; one of a raid of ours on its way over the map is "our raiders, coming home" (or "on their way out", or "our scouts"). The view goes to that dwarf, no longer to the ambush's leader.
- With both settings off nothing stops, and the lines are there.
