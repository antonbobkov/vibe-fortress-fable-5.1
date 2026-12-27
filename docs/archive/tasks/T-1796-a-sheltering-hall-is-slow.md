# T-1796 — A hall that shelters plays slowly

**Closed:** 2026-12-26, in f4a9fb898.

**Source:** the review of 2026-12-26 of trade, farms, animals and people ([report](../../../reports/audits/2026-12-26-the-wider-hall-review.md)) · **Kind:** performance · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

A save of play-test 51 (`c20b-side-stone-troll`, year 8, the Hearth alert given) takes 110 to 140 ms a tick, on a machine with other work on it. The code before the review took as long.

A profile of 200 ticks puts 87% of the time in one question. Each tick, 10 asks for every sheltering dwarf whether there is urgent work for him (`jobs.hasUrgent`). For each job that may be done inside the shelter, `inputFoundInside` (`src/systems/jobs/board.ts`) searches the hall's goods for what the job lacks. The answer is nearly always no, and it is asked again the next tick.

T-1434 and T-1467 left out the jobs that lie nowhere near the shelter. What is left are the orders of the benches that stand inside it.

One way: keep the answer "not found inside" by job and shelter for as long as no item, reservation or tile has changed in a way the search reads, or by a retry of `BLOCKED_RETRY_TICKS` as a blocked job has it. The second moves world hashes; the first must not.

## Done when

The save plays at less than 30 ms a tick on the same machine, and a test counts the searches of a sheltering hall over ten ticks.

## Decision

Done on t-shelter-speed (2026-12-26), another way than the one above: **no answer is kept**. A kept "not found" would have to be dropped by every item, reservation, tile, door, depth of water, forbidden tile and pocket the search reads, and in a siege some of those change nearly every tick. The check asks only *whether* a job's goods lie inside the shelter, not which are nearest, so it need not go through the hall's stock at all:

- **13 `items.foundWithin`** asks the search's own tests (`acceptable`) of the items that lie on the shelter's tiles, found by the chunks the shelter lies in and by the containers that stand on it, and of no other. It reads each item afresh. `ShelterArea.tiles` gives it the tiles.
- **Whose job it is comes first.** `hasUrgent` passes over a job that is not the dwarf's by its own fields, labor or skill (`meantFor`, taken out of `eligible`) before it asks what lies inside. Not for a lever: who goes to one is worked out at the first dwarf that asks in a tick, so an ask left out could give another.
- **Then the slowest thing left** on `b37-sp6` of play-test 49 was the search of a hungry or thirsty dwarf inside its shelter: the whole stock and the whole lake for a thing only the shelter may give. It now asks `foundWithin`, and whether any tile of the shelter is beside water (`besideWater`), before it searches.

Milliseconds a tick, `test/perf/t1796_shelter_ticks.test.ts`, 100 ticks after 20, the two versions one after the other on the shared desktop:

| Save | dwarves, hostiles | before | after |
|---|---|---|---|
| `c20b-side-stone-troll` (play-test 51) | 95, 23 | 133, 124 | 14, 11 |
| `b37-sp6` (49) | 70, 58 | 12.8, 11.6 | 7.3, 7.1 |
| `B2-bonecaller-attack` (41) | 48, 51 | 14.6, 13.5 | 13.6, 12.8 |
| `B2-pursue-half` (43) | 49, 59 | 16.4, 15.0 | 15.4, 14.3 |
| `A17-ambush2` (43) | 38, 38 | 5.8, 5.0 | 4.9, 5.1 |

(two passes each)

Sameness: the world hash of every tick over 1,500 ticks, with the alert ended at tick 1,000 and given again at 1,250, is that of 59c6a01e7 on `c20b-side-stone-troll` (play-test 51), `B2-bonecaller-attack` (41), `B2-pursue-half` (43) and `b37-sp6` (49); and again with the game saved and loaded at tick 500. In a third play every question put to `foundWithin` was put to the whole search too: 98,000 questions, no difference. The answer was nearly always no there, so about 30,000 more were asked by chance on four saves (`SHELTER_ASK`), of goods of the hall and the tiles round them: 10,500 yes, no difference.

What is slowest now: on `c20b` nothing stands out (10 takes about 7 of 16 ms, of which `hasUrgent` 5); on `B2-pursue-half` it is the archers' search for a clear shot (docs/work/T-1797-archers-look-for-a-clear-shot-every-tick.md).

CI: run 52065162650, green, before the merge of T-1795; after it the shelter tests, the saves' and the world-hash goldens were run again locally.
