# T-1205 — A soldier stands two days at its post past its hold marks while a siege's archers stay in sight

**Source:** [T-1178](../archive/tasks/T-1178-shelter-holds-hunger-thirst.md)'s first sweep (run 49163876447, `e0a6ba1e`, against the base 49162967338): `three-years-p2-3` at shift 0 · **Size:** S · **Needs:** the paired sweep (rule change) · **Status:** open

## Why

`dwarf.frozen-2d (duty/On duty)` from tick 340800: Ottar Grimmantle stood at 19,14,32 from tick 338364 with thirst 72, rest 88.3 and hunger 66.7, past the hold marks of thirst (67.5) and rest (75), through a siege that held the alert from tick 337220 to 341880 (day 282 to 285); gloam archers killed three dwarves at 19,11..13,32 meanwhile. 10 § Behavior selection step 5 holds a soldier at its post while a hostile is in sight whatever its marks and its watch (T-1176: "a soldier in a fight is not relieved"), so only a critical need moves it: rest 90, thirst and hunger 85. Archers that keep in sight and out of reach make that a fight with no end for two days. The change of T-1178 does not touch soldiers on duty; it moved the timeline, and the base's `p2-3`@0 had no such siege.

## What to do

Decide whether a hostile in sight holds a soldier's wants only to their hold marks (as an order does), past which it serves them from a target outside the hostile's reach, or whether a soldier under fire that long is right and the invariant should pass over a soldier with a hostile in sight. Include a unit test with a soldier at a station under an archer in sight and out of reach through a three-day alert, watched by the invariant.
