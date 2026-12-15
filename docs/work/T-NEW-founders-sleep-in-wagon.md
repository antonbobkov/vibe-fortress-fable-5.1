# T-NEW — The founders of a new fortress all stand inside the wagon from their first hour

**Source:** the owner's clips of 2026-12-14 (master `510dfe1e`): a new fortress from the embark screen, unpaused with no orders, "all seven founders walk straight into the wagon and show as sleepers", still in it about 34 game hours later at 4× · **Size:** S · **Needs:** the paired sweep and `defence_seeds` (rule change) · **Status:** closed

## Why

Traced on `flat-test` and on generated sites with the default embark (seven founders, the wagon near the map's centre since T-1191). Nothing put them to sleep: the alert stayed `calm`, the rest need started at 20 and rose at its usual rate, and the founders slept only from about 21:00 to dawn, by their schedules. What they did with no orders was idle, and 10 § Behavior selection step 9 sent an idle dwarf with no hearth hall to the saved wagon tile: the centre of the 3×3 wagon. All seven walked onto that one tile within the first game hour and stood there all day (`idle`, "No job"), drawn as hidden outlines inside the wagon with a ×7 crowd mark; at night they slept there on the floor (§ Sleeping), drawn as hidden sleepers' `z`s (T-1200). So from the screen the party went into the wagon on arrival and never came out. The idle anchor at the wagon is old (D-057); T-1191 only moved the wagon to the middle of the view, where it is watched. A hall has had its stand tiles (T-508) so that idle dwarves spread round the hearth; the wagon had none.

## Decision

- **An idle dwarf whose idle goal is the wagon stands round it, not in it.** Its stand tile is one of the tiles on the wagon tile's level within `WAGON_STAND_RADIUS` (3, horizontal Chebyshev) of it with no building on them (the wagon's footprint is one), that it can reach and stand on, chosen by the hall's stand rule (keep its own tile while alone on it, else the tile with the fewest creatures on it or heading to it, ties by the nearest to the wagon tile, then the lowest index). So the party waits round the wagon, each on a tile of its own, the ring just outside the wagon first (sixteen tiles, the next ring twenty-four). With no such tile, the wagon tile as before.
- **Sleep stays in the wagon.** A dwarf with no bed and no hall still sleeps on the floor of the wagon's tile (§ Sleeping): sleeping at night in the wagon is fine (the owner), and changing it would move the rest and the cold rules with it. The wagon's stand-in out of the cold (a covered floor) is stood on as before; the ring is only for the wagon itself.
- **Leisure without a hall is unchanged.** Joy and comfort errands with no hall find no stand and wait, as before.
- **Fixtures that leaned on the old timeline.** The change moves every fixture's timeline from the first hour. Four tests failed on CI for that and were looked into: `dw_walk_idle` asserted the old rule (now: each founder round the wagon on its own tile); the hunter tests `t521`/`t526` waited for wild game the old timeline brought within ten days (now a deer comes by each day without a shot, as their second half already did); `pp_runecraft`'s second seed lost its raid of three, which on that fixture lands on the wagon at the north edge where the party waits, with no hall to go to (its seed is now `pp-runecraft-3`); and `defence_year` lost a dwarf to thirst on day 147 with 333 drinks in stock: on day 125 the script's statue for the Thane's whim went into the hearth hall's corner (13, 4), the one way between the hall and the east bedrooms, while the dwarf slept in a bed there, and it never got out. The script now puts a whim's statue only on a corner where it cuts no way (`cutsAWay`: the open tiles round it form one run), as T-895 kept the west corners clear.
- Spec: 10 § Behavior selection, step 9 (the paragraph after it) and the constants table; `creature-brains.md` § selectBehavior's idle line.

## Tests

`test/unit/dwarves/t-new-founders-sleep-in-wagon.test.ts`: the default embark on `flat-test`, no orders: at noon of the arrival day and of the next, all seven founders are awake, off the wagon's footprint, within `WAGON_STAND_RADIUS` of its tile and each on a tile of its own; at 02:00 between them the sleepers sleep on the wagon's tile. It fails without the fix (every founder on the wagon's centre tile).

## Progress

- Before/after pictures and a note of the first day: `out/t-founders-wagon-shots/` (not in git).
- Runs at `54843926` (merged with master `34d77105`): CI 49426887282; sweep 49426998733 paired with master's 49426953154; `defence_seeds` 49427014431 against master's 49426967940. Next: read the verdicts, put them in the final commit's `Gates:`.
