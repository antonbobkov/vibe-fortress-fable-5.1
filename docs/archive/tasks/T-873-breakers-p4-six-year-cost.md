# T-873 — The siege breakers' six-year cost at peril 4

**Closed:** 2026-12-03, in 7960f806, 9aad0cb8, e9ee1a7a, be48e900, 46109ee5, a2c6868d, 21c182fb, c3fa4883, f6923886.

**Source:** [T-827's work file](T-827-siege-breakers-pacing.md), its six-year probe (a decision made in the merge) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-827's six-year probe (`test/perf/t827_six_year_probe.test.ts`) played four timelines with every siege-breaker row on, then with every renown floor out of reach. Peril 2 is close to free: 22 against 20 dead on `three-years-p2-3`. Peril 4 is not:

- `three-years-p4-1`: 124 against 69 dead, 15 against 64 living at the end. Years 1 to 5 went better with breakers (41 against 67 dead). The gap is Year 6, where a siege of 40 killed 42 on day 603 with no breaker line at all: an ambush the day before had left the alert up with dwarves outside.
- `three-years-p4-4`: 50 against 33 dead, 21 against 67 living. No single massacre: every breaker raid ended "looted", and the fortress stalled at 21 to 29 living.

The three-year sweep does not see this (T-825, T-826 and T-827 each passed it), so the cost lands in Years 4 to 6. The breakers stay on; peril 4 is meant to be hard, but a fortress that stalls for years after every raid is looted is not the intended curve.

## What to do

- Trace `three-years-p4-4` with breakers on (the probe's case, on Actions): what each looting raid takes and kills, and why the fortress does not recover its numbers between raids (migrants, births, food, mood).
- Trace `p4-1`'s day 602 to 603: whether the ambush's alert keeping dwarves outside is the script's fault (a player would call them in) or a rule's.
- Then decide the dial, if one is needed: the peril-4 columns of `src/content/siegeBreakers.json` or the renown floors. Re-run the probe's peril-4 cases and record the before and after.

## What the traces found

The probe gained a trace (`T873_TRACE`, `T873_WINDOW`, `T873_ALL`, `T873_DUMP`, `T873_STOP` in `test/perf/t827_six_year_probe.test.ts`): each season's spirit, wealth and heaviest thoughts, each immigration wave and skip, the goods each party carried off, snapshots of every dwarf, the daily stock, and the tiles round the gate's stair with their walker regions.

- **Master's timelines moved after T-827.** T-766, T-857/858, T-860, T-867 and T-869 (and later T-868) parted both peril-4 timelines, so T-827's figures no longer describe master. On master `d99ec031` (runs 47072265822, 47072271430, 47072276130): `three-years-p4-4` has 51 dead with the breakers and none living from Year 5 (47 dead, 46 living without); `three-years-p4-1` has 90 dead and 30 living (44 dead, 77 living without). T-827's `p4-1` day-603 siege does not happen on master; its timeline was replayed on a helper branch at T-827's commit (run 47054295008).
- **Immigration is not the stall.** Waves of 6 to 12 kept coming; the skips were the season's roll and, right after a raid, the hall spirit. Wealth stood at 40,000 to 60,000. The living fall because each raid with breakers kills 5 to 18.
- **Dwarves locked outside under a warning.** Most of a looting raid's dead were outside the gate when it came, a day after its warning:
  - `three-years-p4-4` on master, day 272: the alert of an ambush came down after the script's look at tick 325160, and the next raid's warning put it up again 60 ticks later with eleven dwarves outside: the ambush's wounded lying by the gate, their medics, and dwarves asleep on the open ground with thirst at 100. The gate's doors locked on the alert's grace with them outside (tick 325640), and they stood there a day. On day 273 the raid killed nine of them where they stood or fled, before its sapper broke in.
  - T-827's `three-years-p4-1`, day 602: the Year-6 siege's warning raised the alert with 18 outdoors, an ambush sprang 120 ticks later, the gate locked on the wounded and the medics outside, and the siege came on day 603 to find them. The 24 surface deaths of its 42 are these.
- **The Year-6 starvation of `p4-4` (master `9dddc3b5`'s timeline).** The halls were cut off from the gate on day 621: the stair shaft's tiles three and four levels down were blown to open air, and no dwarf climbed above the fifth level again. The 18 left had thirst at 100 from day 654 with 160 drink out of reach, and starved on days 670 and 671. What blew: the raid and the siege of days 619 to 621 both came down the shaft through a sapper's tunnel and loitered on the tile nearest the hearth they could reach, two tiles from it and a level above (the second line held them out of the hall level). The siege's powder porter stood there with its two kegs, and 13's powder hazard set them off (a fire, the hearth, within `POWDER_FIRE_RADIUS` on the level below): a great charge's 5×5×3 cube centred on the loiter tile killed 67 of the Gloam and took the two stair tiles. An earlier raid's single keg had left a 3×3 crater on the same tile. The wealth jump of days 634 to 637 is the dead Gloam's gear brought in (arrows 422 to 942, mail shirts 22 to 71, helms, axes, shields), not a bug.
- **The sappers' way in.** On `three-years-p4-4` the sappers' tunnels start on the open ground within two tiles of the gate, which the soil lining never paves, and come in two levels down beside the stair shaft, in front of the second line. On day 381 (master `9dddc3b5`'s timeline) the squad at the gatehouse stair fought the raid in the shaft, and those who fled went out through the tunnel and were cut down on the surface.

## Decisions made in the work

- **The lockout: the gate held open was tried and taken back.** The alert locks `lock_on_alert` doors on its grace (19 § Hearth alert retreat), and a warning is the player's to answer, so the first answer was the script's: keep the gate's doors open while a warning stands, no party is seen (a raid, a siege, bandits, a sprung ambush, a spotted thief) and a fortress dwarf is outside, and lock them on the alert again once nobody is out or a party comes (`a2c6868d`, with a unit test). Its paired sweep was a cost (below): the dwarves outside often never came in (asleep, in treatment, at a need), so the gate stood open all day, and when the party came the doors, set back to `lock_on_alert`, waited a fresh grace on whoever was still out. On `three-years-p4-5` at shift 150 the raid of day 254 walked into the gatehouse and killed 22 where the base lost 9. A cost is not adopted without a decision that it is worth it, and this one is not: the change was taken back (`21c182fb`). Why the dwarves outside do not come in, and what a player does about them, is a follow-up: [T-883](../../work/T-883-stranded-outside-warning.md).
- **The blasted shaft is left to a follow-up.** The rules did what they say: carried powder goes off within `POWDER_FIRE_RADIUS` of a fire on its level or the levels above and below, and a blast clears what its cube holds. But a shaft blown open across two levels cannot be put back with the game's tools (a constructed up/down or down stair needs a floor with open air under it, and a pick does not carve a constructed floor), and the script does not dig a new way. Whether powder should go off through solid rock, and how a player rebuilds a stair in open air, are a decision of their own: [T-885](../../work/T-885-blasted-stair.md). It is a Year-6 event on one timeline; the three-year sweep does not reach it.
- **The sappers' way in at the gate's foot is a follow-up.** Paving the gate's own ground (within two tiles) would stand under the gate's walls and doors, which are put back after a breach, and the lining's reach is the script's design from T-835; widening it needs its own measure: [T-884](../../work/T-884-sapper-gate-foot.md).
- **No dial.** The peril-4 columns and the renown floors stay. The six-year cost at peril 4 has three causes, each found where it lies and filed: the dwarves stranded outside under a warning, the sappers' way in at the gate's foot, and the shaft blown open by powder set off over the hearth. None is a breaker's rule doing other than it says, and turning the breakers down would hide them rather than mend them. Peril 4 is meant to be hard; the target, a fortress that recovers between raids, is what the three follow-ups are for.
- **No rule changed and no behaviour changed.** T-873 leaves the probe's trace (a measurement, run only with `T827_PROBE=1`) and its findings; the spec is unchanged.

## Measurements

- **Six-year probe at peril 4, master `d99ec031`** (`test/perf/t827_six_year_probe.test.ts`, breakers on against every floor out of reach):

  | Seed | Breakers on: dead / living at the end | Off: dead / living | Gate held (rejected `a2c6868d`): dead / living |
  |---|---|---|---|
  | `three-years-p4-4` | 51 / 0 (gone in Year 5; run 47072265822) | 47 / 46 (47072276130) | 93 / 0 (47117722044) |
  | `three-years-p4-1` | 90 / 30 (47072271430) | 44 / 77 (47072276130) | 79 / 37 (47117728927) |

  The branch's final state plays as master `d99ec031` (no behaviour change), so its probe is the first column.
- **The rejected change, `a2c6868d`** (the gate held open under a warning):
  - Paired sweep (run 47117698924, base 47084972893 on `t873-base` at `d99ec031`): **cost**. Deaths 170.5 → 193.25, **+22.75** (± 10.98, 2.07 noises); living 1052.75 → 1013, **−39.75** (± 19.03, 2.09 noises); deaths rose in 20 seed-shifts and fell in 14 (+1.03 noises); 37 of 80 timelines moved, none at peril 0. Largest movers: `p4-5` shift 150 (+20), `p4-2` shift 50 (+19), `p2-5` shift 150 (+18). In both sweeps the seed job `p4-4` shift 100 fails T-176's invariants (the base's `p4-5` shift 50 too), as on master.
  - Defence, 8 seeds (run 47117706066): pass, 6.63 raids turned back and 6.63 soldiers who killed of 8.
  - Instrument (run 47117712070): pass, pooled median 13, worst 8.5, sum of the living 151.25.
  - CI (run 47117716486): pass.
- **The traces** (runs 47045505210, 47058037670, 47058482617, 47092787246, 47092819711 on `t873-breakers-p4` and `t873-trace-pre`; 47054295008 on `t873-trace-827`, T-827's timeline) are described above.
