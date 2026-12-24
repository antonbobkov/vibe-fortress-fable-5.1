# The unquiet dead, measured in the sweeps

**Branch:** t-dead-measure-sweeps · **Date:** 2026-12-23 · **Commit examined:** master `cd617cf7f` for the fallen fort; master `07d123770` with the slow-hostile fix (T-1503) for rows 2, 3, 4 and 13; master `df61aa63d` for row 8 on the wide map · **Kind:** measurement · **Source:** [the unquiet dead, detailed](../designs/2026-12-23-the-unquiet-dead-detailed.html#measure), section 10, rows 2, 3, 4, 8 and 13; [T-1495](../../docs/archive/tasks/T-1495-dead-measure.md)

## The fort that was wiped out

No fault of the merges: the timeline shifted. `three-years-p4-4` at shift 150 went from 74 living to none between `94606e392` and `d5ab59165`. Played at each merge between them (to day 190, runs 51437392727 and 51438642204), the timeline is the same creature for creature up to T-1482 (`af59def85`) and parts on day 111 with T-1483 and T-1484 (`fcd3fc99b`), when three dwarves keep the first wake.

- **It falls as often before.** Over fifteen shifts of the seed on each side (0 to 500), two forts fell on `94606e392` (shift 250 on days 184 to 186, shift 350 on days 149 to 154) and one on `d5ab59165` (shift 150). Shift 250 stands on `d5ab59165`. Shifts 0, 50 and 100 of `d5ab59165` are read from the sweep of `t-fix-shelter`, which is that commit with the shelter fix; the 94606e392 sweep gives its own. The siege of day 184 also took this seed at shift 100 in three sweeps of 12-22 (51205388417, 51207146260, 51228222323), before any of the unquiet dead.
- **It falls the same way.** In shift 250 on the old code and in shift 150 on the new, the raiders come down the marksdwarves' gallery stair at (31,16), about 400 to 600 ticks after they arrive, long before the gate's door breaks.
- **No mourner was out.** At the siege nobody was at a wake or a grave. In the thirteen timelines played with the wake, an alert caught mourners twice, both times inside the hall; they left off within 80 ticks.

## The rows

| Row | Number | Verdict | Change |
|---|---|---|---|
| 2, mood of the remembered dead | Mean mood -0.01 (se 0.12) with it; the share of dwarf-days at the cap +0.002 points; none of its thoughts among the three largest | **pass** (at most +3, +2 points) | none |
| 3, lost work | Jobs a dwarf-year +0.25 (se 1.17) on 237, so 0.1%; 229 wakes, 45 visits | **pass** (within 1%) | none |
| 4, lingerers | The hall that leaves four bodies out has a mean mood 5.9 to 8.1 lower over the year, in seven of seven pairs; each habit at most 28 nights; no fort falls that stood without them | **pass** (at least 4; at most 28; none) | a lingerer leaves a tile that can no longer be stood on |
| 8, the mere | 3.5 to 5.1 mist nights a year by biome, 4.4 over all; 0.12 dwarves a fort a year dead of the drowned where the hall calls everyone in and never buries, and none of those forts fell; the hall that buries reaches quiet by day 224 in 12 of 16 | **pass** (4 to 7; at most 1; none), with the deaths counted another way | the drowned come up to a shut door |
| 13, the bone-caller's cost | Dwarf deaths 355 with it, 390 without, on 24 timelines at peril 4; 16 raisings, one dwarf killed by a risen; the same one fort falls on both sides | **pass** (at most 5% more; none more) | none |

The words "unmeasured" are gone from `WAKE_MAX`, `GRAVE_VISIT_TICKS`, `LINGER_HABIT_DAYS`, the bone-caller's peril, first year and counts, `MIST_DAYS_MIN`/`MAX` and `MERE_BODIES_MIN`/`MAX`.

## How the rows were read

- **Row 3.** Fewer dwarves died with the wakes than without (482 and 574). The runs differ by about 6.5% on their own, so nothing is claimed from it.
- **Row 4.** One of 28 seasons is under the line: 2.0, the first season of one pair. Without the lingerers themselves the neglecting hall is 2.1 to 3.9 lower, so they add about half. In the sweep 309 dead lingered, in 50 of 80 timelines, all at perils 2 and 4; half were at rest within 12 days.
- **Row 13.** The totals are too noisy for a line of 5% on their own. The direct cost, one dwarf in 24 timelines, is what decides.

## Row 8: what changed in the line, and why

The design compares all deaths with the mere on and off. That difference has a standard error of 0.58 a fort a year on 40 timelines, against a line of 1: a mere that killed nobody could fail it. The line now counts **traced** deaths: dwarves the drowned killed, or who died of a wound they gave (blood loss, infection). At most one a fort a year; and no fort whose fall follows from such wounds.

It is also read on another map. The sweep's map is 48 tiles wide and puts the mere about ten tiles from the hall. The game's is 96, where the gate lies 19 to 41 tiles from the mere. On the small map the drowned were at the gate at once, mostly met the soldiers there, and halls with the mere lost 1.5 to 1.7 dwarves a year more than without (se 0.6 and 0.75). The figures below are from the wide map: eight seeds at perils 2 and 4, two shifts each, three years.

| Hall | Fort-years | Traced deaths a year | All deaths a year | Nights within 14 tiles of the gate | Nights someone was hit | Fell |
|---|---|---|---|---|---|---|
| Calls everyone in, never buries; before the change | 48.0 | 0.15 | 3.4 | 71% | 4% | none |
| The same, **after the change** | 48.0 | **0.12** | 3.3 | 92% | 5% | none |
| Ignores the mist; before | 48.0 | 0.40 | 3.1 | 59% | 17% | none |
| Ignores the mist; **after** | 47.7 | **0.69** | 5.5 | 92% | 37% | one, day 304 |
| Calls everyone in and buries; before (a round before that: 0.11) | 46.4 | 0.17 | 4.1 | 59% | 7% | two |
| The same, **on the code of 12-23** | 46.7 | **0.15** | 3.1 | 77% | 9% | one, day 185 |
| Calls everyone in, never buries; **with T-1539** | 48.0 | **0.10** | 3.0 | 95% | 3% | none |
| Calls everyone in and buries; **with T-1539** | 47.5 | **0** | 4.4 | 96% | 2% | one, day 276 |

- **The hall that ignores the mist** loses more, as it should. Its fort fell to the siege of days 301 to 304, with 61 of its 78 dead in those four days; the drowned had killed four before it.
- **The burying halls that fell** did so before the change. One (p4-3, day 267) has no wound of the drowned. In the other (p2-6, day 226, a hall of eleven after a year, and the nearest to its mere) the drowned killed four of fifteen, one militia dwarf at a time; five starved and a raid killed four. Those wounds had a part in it. The same hall never burying stands, before and after.
- **The burying halls on the code of 12-23** (`0de490821`, sixteen forts) pass. The drowned killed seven, all soldiers out of doors under the alert, five of them in the two forts of p2-6, nearest its mere. One fort fell (p4-1, shift 50, day 185) to the Gloam: raids on days 60, 150 and 184 killed all seventeen of its dead, and no drowned ever touched a dwarf there. No drowned came under a roof in 124 nights.
- **Some nights nobody came.** On 29 of those 124 none came within 14 tiles of the gate, 18 of them in two forts. Trees shut pieces of the shore off. The mere gave up a body on such a piece, no one could fetch it to bury it, and it rose there each mist night and led the others, who stayed with it. [T-1539](../../docs/archive/tasks/T-1539-drowned-in-a-pocket-of-trees.md) keeps both the drowned and the bodies to shore with a way to the wagon.
- **With T-1539** (sixteen forts of each hall, on master `1ada069cd` with that change, so with what else master gained since) both halls pass, and nobody comes on 5 of 118 and 11 of 235 nights. The burying hall of p4-1, shift 50, fell on days 274 to 276 to the Gloam and their risen; no drowned ever touched a dwarf there. On five nights in four forts some drowned was under a roof, once down on the hall's level, and hit nobody; why those halls stood open was not traced.
- **Every night was warned** a day ahead.
- **The never-burying and ignoring rounds after the change** were played with a trial of it on the measuring branch, the same rule in other words; the burying round is the code as it is on master.
- **What a night costs** a hall that calls everyone in: 0.2 jobs a dwarf instead of 1.1, for about 490 ticks of alert. The script gives that alert; how a player answers is not measured.
- **Does a burying hall come to quiet?** 12 of 16 by the end of the second year (days 95 to 206), one on day 228; 12 of 16 again on the code of 12-23 (days 95 to 216) and with T-1539 (days 87 to 203, one more on day 233). In an earlier round 6 of 16 did: the script's coffins waited behind other orders.

**The claw stays.** A blunt blow of the same strength (8) was tried on the small map: 52 wounds and nobody dead, against ten dead of 35 wounds with the edge. The line passes without it.

## The dead before a shut door

The drowned stood on the shore on most nights. A party of the mindless goes for the nearest dwarf. The map's regions take a door that is shut but not locked for a way through, so the dwarf counted as reachable; the walk then failed, and the party waited and chose the same dwarf again. With the door **locked** they came up to it, as the spec says.

- **The change.** When that walk fails they go to the tile before the door (18 § Party AI, A mindless party).
- **The revenant** had the same fault and has the same fix. **The restless dead** go only for a dwarf in sight within 7 tiles of where they rose, never set out for one behind a door, and stand by design; the leash is unchanged. **The barrow wight** keeps his barrow by a rule of his own and stands there. **The risen** of a bone-caller already try another dwarf at each look. None of these three shares the code.
- **The door holds.** In 236 nights of the hall that calls everyone in, some drowned was under a roof on six. On four a ram or a sapper had opened the hall and nobody had closed it (p4-3's gate, rammed four days before; p4-2's tunnel, open from day 232, on three nights); on one a fight held the gate open; on one the drowned stood under the gateway's roof.
- **Those inside stay calm.** On two nights with the drowned at the door (p2-4, days 50 and 68; T-1516 in), none of the dwarves inside were in flight on the first, and 3 of 84 sightings on the second, after a fight outside.

## Not measured

- Mood from the hall of ancestors: no fort of the sweep had one.
- Thieves spotted by lingerers.
- The mist nights under a player's own orders.
- The revenant and the barrow wight in a sweep: none of its maps has their ground.
- A fault seen on the way: without the remembered dead, a soldier of p4-2 (shift 50) stood on duty for two days at thirst 91 through a raid's alert. It is the fight T-1515 found and fixed: [T-1536](../../docs/archive/tasks/T-1536-soldier-parched-at-his-post.md).

## What was run

`measure.yml` (`suite=perf`): 51469660010 and 51469695910 (rows 2, 3); 51480955798 (row 4's halls, row 8's cadence) and 51483317519 (row 4's sweep; row 13 with 51469660010); 51486498825 and 51502054094 (row 8, small map and wounds); 51506569342, 51510504020 and 51511826475 (row 8, wide map). Two jobs of 51510504020 are red on checks of the sweep (too few bedrooms; a lingerer on a tile that cannot be stood on, fixed here); their figures are whole. The finished code: `ci.yml` 51518403270, green. The burying halls on it: 51522011318, on the branch `t-fix-parched-tr` (not for master); three jobs are red on checks of the sweep, their figures whole: too few bedrooms in both forts of p2-6, and a lingerer seen on a tile it cannot stand on, inside the hour it has to leave it (the check now gives it that hour). Both halls with T-1539: 51542258078, on the same branch; two jobs are red on too few bedrooms, their figures whole. The switches and the night record are on the branch `t-dead-measure-sweeps-tr`, which is not for master.
