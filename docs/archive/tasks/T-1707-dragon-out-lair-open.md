# T-1707 — While the dragon is at our gate its lair lies open, and nobody is let out to rob it

**Closed:** 2026-12-25.

**Source:** play-test 47 · **Severity:** medium (the best trick of the kind cannot be played) · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Save `H6-drakecomes`. The hoard drake has come to the hall for what was stolen from it. The send screen for its lair says "It is here, so it is not there. Nobody lies by the heap until it goes home." and 48 of 48 won, nobody hurt. Two lines on: "A great beast is about. Nobody leaves."

27 says a party that sets out then finds only the heap (§ The fight, The lair). It never can: `threatNear` counts a great beast as any other foe, and no date of a beast falls while a party is on its way to the lair. So the screen offers what it forbids.

## What to do

A sneak or a storm on the lair of the very beast that is here is not refused for that beast (`threat_near`), if nothing else is about. They leave by the edge farthest from it. The drake goes home while they are on the road or at the heap, as its days have it: if it is back before them they find it at home, awake. The screen says so: "It leaves here in 2 days. It is 2 days to its lair." The choice is good: send the squad to the lair, or keep it at the gate.

## Done when

From the save a party can be sent; a test has one that finds only the heap and one that is too late.
