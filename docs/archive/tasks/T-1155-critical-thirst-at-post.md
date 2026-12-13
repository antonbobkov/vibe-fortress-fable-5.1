# T-1155 — A soldier at its post goes twenty hours at a critical thirst

**Closed:** 2026-12-13, in 230b6685.

**Source:** [T-1151](T-1151-sweep-soldiers-frozen-on-duty.md)'s trace of `three-years-p2-1` at shift 50 (measure run 49037764809, master `6b773828`) · **Size:** S · **Needs:** — · **Status:** open

## Why

Lida Hearthgate (Endurance 69), posted at 31,8,32 under a hearth alert from tick 295340, crossed thirst 85 near tick 298800 and stood at her post until thirst 100 (tick 300060), sleeping on the floor there at her critical rest. A critical need wins in every case (10 § Behavior selection step 4), so her thirst errand found no drink it could reach from the post. At tick 301800, after a dread flight carried her to 22,14,32 on the same level, she drank there at once. Either the drink at 22,14,32 came later, or the search from the post missed it (a locked door of the alert, the last-resort loose drink, or the level's route). Before T-1128 her rest put her to sleep within a day and the frozen-dwarf invariant never saw it.

## What to do

Replay the seed to tick 298800 with `THREE_YEARS_WATCH=117441381` and trace the thirst search from 31,8,32: what drink exists on the level and why none is reachable. Fix the search if it misses reachable drink; if none is reachable, say what a posted soldier does (10 § Eating and drinking), with a unit test.

## Progress (branch t-sim-1155-1156)

- Traced on `3f31337a` with a drink-search probe (measure run 49075604219, branch `probe-t1155-thirst`): Lida's post was the gatehouse stair head 31,8,32, where the scripted player stations the melee squad for a raid. The alert locked all six `lock_on_alert` doors of the gatehouse (31,7,32 and 31,9,32 above, the four at its foot on z 26) around her: every drink search from the post (barrel on a stockpile, barrel anywhere, loose, unreserved) found nothing, with 940–990 drinks in the fortress. At about tick 301500 the Gloam broke the north door (31,7,32 leaves the locked list), she was put to flight onto the surface and drank from a barrel at 22,14,32 at once.
- Decision: the search misses nothing and a locked door blocks everyone (19 § Hearth alert retreat says so for soldiers shut in at their post). No rule changes; 10 § Eating and drinking now says what a soldier shut in at its post does: goes without, looks again each hour past its hold mark (T-1151), drinks once a door opens, sleeps on the floor at its post past its rest mark. Test `test/unit/dwarves/t1155-shut-in-post.test.ts`.
- The scripted player's gatehouse post for a long raid alert is a follow-up: docs/work/T-1175-gatehouse-post-without-drink.md.
