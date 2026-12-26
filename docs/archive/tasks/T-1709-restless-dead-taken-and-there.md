# T-1709 — "The place is taken", and the same hour nine restless dead are in it

**Closed:** 2026-12-25.

**Source:** play-test 47 · **Severity:** medium · **Size:** S · **Needs:** nothing (near t-raids-tuned, which changes who is in an old hall) · **Status:** open

## What was seen

Save `Y9`. Three dwarves sneak into Frostdeep, whose dead are up at night. They hold the passage until sunrise, and then the dead lie down. The log: "Our raiding party is home from Frostdeep, and the place is taken". The tale: "0 of 9 restless dead left". The raids panel in the same hour: "old hall, scouted today: 9 restless dead". The next raid meets nine again, those struck down among them; it was so after the first visit too.

`road.ts` empties a place only when nobody stands and nobody waits; those the sunrise laid down are waiting. The words for "won" do not know it.

## What to do

Decide which it is, and say it in all three places:

- the dead who were struck down stay down for good, and the others are there next time: the place keeps the count (as a barrow field keeps its mounds), and the log says "The rest of its dead lay down at sunrise. They will be up again.";
- or a hall whose dead were all down once is quiet for good, and stands empty.

The first is better: a second visit finds four, not nine.

## Done when

The log, the tale's count and the panel say the same number after a sneak that lasted until sunrise.
