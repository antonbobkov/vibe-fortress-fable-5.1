# T-1864 — Forty idle hands beside four thousand things that wait for room

**Source:** [faults in the week's code](../../reports/audits/2026-12-29-faults-halls.md), asked of play-test 63's hall · **Kind:** rule that surprises · **Severity:** medium · **Size:** S · **Needs:** 1 nothing; 2 the owner's pick · **Status:** open: 1 is built, 2 is measured and waits for the owner

In play-test 63's hall ten years of arrows, armour, bones and seeds lie about while 40 to 59 of 105 dwarves have nothing to do. Nothing is wrong with the hauling: every stockpile that takes these things is full, so there is no job to give.

| Save | Loose, waiting for room | Of them at the surface | Free tiles on the four Everything stockpiles (137 tiles) |
|---|---|---|---|
| s17, Spring of Year 11 | 3,917 | 1,515 | 0 |
| s32, Spring of Year 12 | 4,934 | 2,188 | 0 |

Nothing is forbidden and no order stops it. The largest heaps are seeds and straw on the farm level (2,170 in s17) and arrows. On the 137 tiles lie 32 single stacks of arrows in s17 and 41 in s32, and none of these stockpiles asks for bins, since bins start at 0.

**With room** (each save played on for ten days, once with 600 tiles of Everything and 200 of Refuse laid round the entrance, once without; two-day averages of the idle):

| Save | Idle, as it was | Idle, with room | Hauls, as it was | Hauls, with room |
|---|---|---|---|---|
| s17 | 16 to 48 | 1.4 to 1.7 | 150 | 616 |
| s32 | 23 to 36 | 1.3 to 1.7 | 157 | 666 |

More than a thousand of the things lay under the new stockpiles and counted as stored at once. Of the rest (2,860 and 3,653) some 450 and 525 were put away in the ten days, for most lie fifteen levels down and are carried one stack a trip.

**What the player is told:** "Stockpile #6 (Custom) is full.", a note in the log, once each time one fills (26 from Spring of Year 10 to Summer of Year 11). Nothing says how much waits, and the idle list does not say that there is work for want of a stockpile.

**Ways to mend it, the owner's pick:**

1. Say it where the idle are looked at: "41 idle. 3,900 things wait for room: lay a stockpile [z]." No rule changes.
2. Everything stockpiles may have some bins from the start, as Food has barrels. This changes how a hall works and wants a measurement.

**Check:** a unit test of the line with a full stockpile and idle dwarves, and none when there is room; for the second, the long halls before and after.

## Progress

2026-12-29, way 1. While ten or more are idle and 300 or more things wait for room (`ROOM_WAIT_IDLE`, `ROOM_WAIT_THINGS`), the units and the jobs panel say so in the alert colour: "47 idle, and 3973 things wait for room (most: seed, textile, ammo). Every stockpile that takes them is full: lay another [z]." A hint says it once in a hall's life (`hint_no_room`), and nothing repeats it in the log. What no stockpile takes, what is forbidden and refuse the hall does not haul are not counted. The two numbers are judged from the two saves (s17 47 idle and 3,973 things, s32 18 idle and 6,760), not measured over other halls. No rule of the hall changed. Test: test/unit/ui/t1864-room-wait.test.ts.

2026-12-30, way 2 measured: [bins from the start](../../reports/audits/2026-12-30-bins-from-the-start.md). Nothing in the game changed; the arm is the branch `t-bins-measure-arm`, never merged (`BINS_TILES=4`, and `BINS_PACK=1` for packing).

- **Plain** (a bin for every four tiles, one kept empty, ordered by the player): idle 31 to 29 in s17 and 32 to 32 in s32 over ten days; over twelve halls of nine years no change in Year 9 (35%), and 8,840 to 7,710 loose things. A full stockpile has no free tile to set a bin on.
- **Packed** (what lies loose on the stockpile goes into its bins too): idle 31 to 11 and 32 to 3; in the long halls 3 points less in Years 4 to 7. But 961 things stolen a hall against 367, whole bins at a time.
- More died in both (14 a hall; 22 and 17), not explained.

**For the owner to pick:**

1. Leave bins at 0 from the start, and do no more.
2. Leave them at 0, and build the packing for stockpiles the player has given bins (recommended if bins are to help at all; first look at the theft, and at p3-2's goods for the depot that waited).
3. Bins from the start (not recommended).
