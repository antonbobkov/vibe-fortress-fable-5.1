# A hunt for faults in the new rules for fights, the Deep at the door and deepsilver

**Date:** 2026-12-31 · **Branch:** t-faults-1231 · **Base:** 9aededf32 · **Read:** the merges a2311fdfa (T-1886, T-1888, T-1889, T-1890) and 9aededf32 (T-1887), each rule in `docs/` beside its code.

## What was found and mended

Each has a test that fails without the mend.

| # | What a player saw | How bad |
|---|---|---|
| 1 | Two beasts, one far above the other, counted as one fight, even ten levels apart. The second fight did not stop the game, nor did its first death, and the line said "2 blind stalkers are in the halls!" when one was in a cavern | medium: a danger was hidden |
| 2 | A Maw is killed at a door while a hollow crawler still stands there. The next Maw broke the same door and no line said so | medium, seldom |
| 3 | A wall of "any material" waits, and the first deepsilver comes into the hall. If a builder was free before the next full hour, the bar went into the wall | medium, seldom |
| 4 | With only deepsilver in stock such a wall waited for "1 bar, log, stone…" and did not say why the bars beside it were not used. What a workshop still wants counted them as usable | small |
| 5 | After a load in the middle of an alarm, a squad cut off from its post was not told of if an earlier alarm had had such a line | small |
| 6 | When a second squad was cut off later, the line still named the first one, though it stood at its post by then | small |
| 7 | A squad with half its members at the post could be said to be cut off from it | small |
| 8 | "They find no way in. Rock, walls and locked hatches hold them." with a raised bridge or a closed floodgate in the way. The line names them now | small |
| 9 | "A the Hollow Maw is in the halls!" | small, older |

For 1 a level now counts seven tiles instead of two: a dwarf sees 14 tiles, or two levels. So more than four levels apart is always another fight.

Tests: [fights](../../test/unit/ui/t1889-one-stop-for-a-fight.test.ts) (1, 9), [the door](../../test/unit/threats/t1887-the-deep-behind-a-shut-door.test.ts) (2, 8), [deepsilver](../../test/unit/workshops/t1890-only-by-name.test.ts) (3, 4), [posts](../../test/unit/ui/t1888-cut-off-from-the-post.test.ts) (5, 6, 7).

## The Maw and the wyrm at a door

The wyrm had no test; it has five now. In small halls built for it:

- **The clock is true.** The wyrm alone breaks oak, granite and iron in 1,199, 2,399 and 4,799 ticks; the panel says 1,200, 2,400 and 4,800. With the Maw beside it, half of that.
- **The alert** comes once for each door. As merged it did not stop the game under the default settings; the monster's coming and the broken door did. It does now (below).
- **Behind the door** it goes for the nearest dwarf. The next door stops it again, also one that is only shut, and has its own alert and its own clock.
- **A raised bridge and a closed floodgate** hold it. Lowered or opened, it comes in.
- **A door set to stay open while it is being struck** goes on being broken, as the rule says.
- **A save and a load in the middle,** with the two at the door: both games break it on the same tick and end the same.

**What a break-in costs.** No saved hall ever had one at a door, so the probe made the place: a passage in the rock behind a locked granite door, some twelve steps from the hearth. Three halls (one of them at three moments) of 51 to 64 dwarves with 12 to 19 soldiers, four plays each, eight days: 100 plays, run 52921205207. Dead more than in the same hall without the monster, intervals over the five moments:

| | Nobody at the screen | All squads posted behind the door |
|---|---|---|
| Hollow Maw | +0.9 (0.6 to 1.3), at worst 3 | +0.1 (-0.8 to 1.2), at worst 4 |
| Magma wyrm | +1.2 (0.5 to 2.4), at worst 4 | +0.3 (0.1 to 0.7), at worst 3 |

In every play the door was broken 49 to 50 hours after the monster came. The monster was killed in all 80 plays that had one. These halls are well armed, and three of the five moments are the same hall, so the numbers are rough. A hall with few soldiers was not measured. The probe is `test/perf/deep_break_in_probe.test.ts`; its saves are on the branch `t-faults-1231-measure`, which is not for master.

## Looked at and sound

- **Stops.** Played with made-up blows: a load in the middle of a fight (the next blow and the next death stop the game again), one who bleeds to death after the beast is gone or a day later (stops), a raider of the same party at another door (no stop for the blow, as before; the broken door and the first death stop it). Covered by the tests that were there: a miner struck beside the post, guards who lose one after the other (the line is red in the log, the first death stops), a pause of some hours. Whatever does not stop the game was in the log each time.
- **Deepsilver.** Orders of any material, of "metal", of a list that holds it (the circlet) and of iron or steel only: each waits and says why. Whims, ideas and studies leave it, by reading. An order in an old save is an order of any material and is read afresh each time. No repair takes a bar. Things marked for melting are let through, by reading.
- **"They come one by one"** is worked out anew each time the panel is drawn. It is gone when the squad stands together, on hold, and while a way to gather is under way. By reading.
- **"Cannot get to their posts"** comes once an alarm and not each hour.

## Seen, and not proven to be faults

- A soldier on duty who fights in a cavern 15 to 28 tiles from guards at their post joins their fight and does not stop the game until somebody dies. The rule says so only for the halls.
- The stop for the wounded who are shut outside comes once an alarm, also when the second group is shut out by another door. The line itself comes each time.
- "One by one" counts soldiers who are asleep.
- A saved game of the small test hall parts from the unbroken one at the turn of the first day, in the system for wild animals. It does so with a lone crawler and no blow struck as well, so it is not the new rule. It looks like a setting of the test hall that a load does not keep; that was not followed up.

## Decided: the Deep at a door stops the game

A player at full speed could miss the two days in which squads can be sent to the door. The orchestrator decided on 2026-12-31 that the game stops when the Deep begins to break a door. It is a danger line now, under the setting "Auto-pause on danger". A further door that the same monster begins on within a day of the stop is an alert and does not stop the game; another monster, or a door a day later, does. After a load the next door stops it again. The same [test](../../test/unit/ui/t1889-one-stop-for-a-fight.test.ts) covers it.

## The long halls

No full sweep was needed. The mended rules can only act in a hall that wakes the Deep or holds deepsilver. By the notes of T-1887 none of the twelve long halls wakes the Deep, and by those of T-1890 four hold deepsilver: p0-1, p0-2, p1-1 and p3-1. Those four were played nine years (run 52922453037): each ends on the world hash of the base, run 52756220690. That shows the mends do no harm there, not what they do: these halls do not meet the cases above.

## Not reached

- No game was played by hand, and the changed lines were not looked at in a browser.
- A second Maw in a real hall, and a break-in in a hall with few soldiers.
- Whether hollow stalkers should break doors is the owner's question and was left alone.
