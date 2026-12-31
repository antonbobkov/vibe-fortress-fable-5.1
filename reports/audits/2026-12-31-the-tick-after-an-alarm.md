# The tick after an alarm

The tick after a Hearth alarm in the Year 12 hall takes 34 ms where it took 60: 43% less. The aim of
[T-1891](../../docs/archive/tasks/T-1891-the-tick-after-an-alarm.md) was half, so it is just missed. The 300 ticks that follow take 18% less. The world is the same to the hash.

## Before and after

"Before" is `2c3c6f935`, "after" is `7a25a8bd6`. Milliseconds, the quickest of five passes, both codes in turn in one job on GitHub; in brackets
the change in each of the five pairs.

| Hall | | Before | After | |
|---|---|---|---|---|
| `s32`, Year 12, 106 dwarves | the tick after the alarm | 60.5 | **34.2** | −43% (−41 to −47) |
| | a tick of the next 300, mean | 7.5 | **6.1** | −18% (−16 to −18) |
| | the alarm's own tick | 53.2 | 49.4 | −7% (−15 to 0) |
| | a tick in calm, mean | 7.4 | 7.5 | no change (−7 to +1) |
| `s32`, every door set to lock ¹ | the tick after | 32.8 | **23.5** | −26% (−35 to −23) |
| | a tick of the next 300, mean | 5.6 | **4.6** | −18% (−21 to −13) |
| `s35`, siege | the tick after | 24.3 | 20.8 | −14% (−19 to −9) |
| `s46`, Year 6, 76 dwarves | the tick after | 15.7 | 14.9 | not certain (−25 to +6) |

¹ From another job on another machine; there the alarm was lowered after some 240 ticks, so its "next 300" holds 60 calm ones.

## What is kept, and what ends it

What one dwarf has looked at is not looked at again for the next. Nothing is saved with the game.

| Kept | For whom | Ended by |
|---|---|---|
| The ground round a drink or a meal, searched from there as well as from the dwarf: a place the foe shuts in is found to be so after 409 tiles, not 14,571 | those of one faction who ask with the same foes in sight | the next tick (the foe's ground is drawn anew); any change of the ways |
| The steps from each tile | the same | the same |
| The tiles of a room under 256 tiles, for all who shelter in it | everyone | any change of the ways; a door or the sky over it among them |
| What lies in an area, and where each barrel stands | everyone | anything made, destroyed, moved, taken up, put in or taken out, or installed; whoever or whatever moves; any building written |
| The free places of the hearth hall | everyone | whoever moves, comes, dies or loses his body; other tiles of the hall |

"Any change of the ways" is the map's count of them: a wall or floor, a building, a door's lock, a forbidden tile, fire, water that gets deep or shallow, ice,
and the ground shut off round a charge. Whether a thing is reserved or forbidden, whether its tile is under fire, and whether it can be reached is never
kept: that is asked each time.

Two more things are not kept, only read with less work: water for a dwarf who may drink only in his shelter is looked for in the shelter and not over the map, and the
place to sleep on the floor is looked for only when it is sleep that he wants.

## How it is known that the world is the same

- All eight saves of the report of 12-30 were played for 3,000 ticks on both codes, each in three ways: as they are, with every door set to lock, and as
  they are with no need touched. Hearth was sounded three times in each. In the first two ways a third of the dwarves were made thirsty or hungry at each alarm, from
  just wanting to critical. The hash was compared every 50 ticks: the same in all 24 plays, 60 of 60 each. At the end 19 to 40 foes were on the map; in `s29` none of them was where a dwarf had to go round it, in the other seven they were.
- The world was the same in every timed pair too.
- `test/unit/t1891-the-tick-after-an-alarm.test.ts`, 27 tests: each thing in the table above that ends a kept answer is changed, and the answer held against
  a whole look. Three of them try hundreds of random grounds and random moves of goods. With each mend, or each thing that ends it, taken out, a test fails. One
  exception: the counts of moved goods overlap, so a single one of those can go and nothing fails; all of them together cannot.

## What is left

- **The rest of that tick.** About a third of it is two dwarves who have to go out for a drink: a look over the map for water and a way of
  some 5,000 steps, each made once. The rest is many small things. I saw no safe and modest way to the last 4 ms.
- **The alarm's own tick with every door set to lock**, 15 to 17 ms longer than on 12-29 in `s46`: this is the one search for who holds which gate. The rule needs it, so it was left.
- **Choosing a squad's station**, 0.5 ms a frame dearer than on 12-29: I read what changed in Military since, and no cause was plain. Not measured, not mended.
- **A fault seen on the way**: two thirsty dwarves stood still for 48 and 136 ticks, setting out for water in a cavern that is kept out of, and
  dropping it, on every tick. Filed; to mend it changes the world.

## Not checked

The owner's desktop, and the game in a browser: the times are of the ticks alone, in node.

Runs 52933715980 (times and hashes) and 52932375903 (every door set to lock). The scripts are on the branch `t-tick-after-alarm-probe`, which is not for master.
