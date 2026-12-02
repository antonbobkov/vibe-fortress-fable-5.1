# T-845: the squad behind a gate, spread at the breach

**Task:** T-845 · **Date:** 2026-12-01 · **Code:** master `601ca70a` (base); branch `t845-breach` `cac1f863` · **Source:** [the first breach arena](2026-12-01-t845-breach-arena.md) and its follow-up, now part of T-845 ([work file](../../docs/archive/tasks/T-845-breach-one-at-a-time.md))

## The change

The first breach arena found that soldiers waiting at a broken gate all stood on the one tile from which their walk steps onto the doorway, crowded, and fell there. Now (16 § Squads, At a doorway):

- A soldier begins to wait when one of its walk's next three tiles is a doorway that a hostile holds (on it, or beside it on the far side).
- It takes a place on its side within two tiles of the doorway, nearest the doorway first, `CROWD_FREE` (2) to a place, in id order.
- It strikes what comes beside it and fights what comes through to its side.

## The arena

T-842's army arena with the gallery gatehouse and the melee squads posted in the yard behind the gate:

`T842_ARENA=1 T842_POST=gate T842_THREATS=p2-siege,p4-siege T842_ARMIES=steel12,steel12+marks`, 24 trials a row, on GitHub (`measure.yml` perf suite).

- Base `601ca70a`: run 46774584196. It gives the same rows to the trial as the base `5fddca1c` of the first report.
- Branch `cac1f863`: run 46774580295.
- Every trial is in [the data](../data/2026-12-01-t845-breach-spread-arena.jsonl) (`code` names the side).

| Threat | Army | Side | Broke | Soldiers lost (of 12) | Raiders killed (± se) | by soldiers | by their own side | Soldiers' hits given / taken |
|---|---|---|---|---|---|---|---|---|
| p2-siege (42) | steel12 | base | 0 | 12.00 | 7.00 (± 0.26) | 4.88 | 2.12 | 63 / 383 |
| | | T-845 | 0 | 12.00 | **10.88** (± 0.35) | 5.83 | **5.04** | 99 / 331 |
| p4-siege (53) | steel12 | base | 0 | 12.00 | 3.54 (± 0.18) | 3.42 | 0.12 | 39 / 305 |
| | | T-845 | 0 | 12.00 | 4.00 (± 0.26) | 3.62 | 0.38 | 40 / 340 |
| p2-siege | steel12+marks | both | 24 | 0 | 18.2 | | | gate never broken |
| p4-siege | steel12+marks | base | 21 | 1.67 | 24.7 | | | gate broken in 4 |
| | | T-845 | 21 | 1.46 | 24.4 | | | gate broken in 4 |

- **No dwarf is saved.** The squad of twelve behind the gate is still lost in every siege, and the ten civilians with it.
- **More raiders die at peril 2, beyond the noise.** 10.9 die where 7.0 did. The soldiers land half again as many blows (99 where 63) and take fewer (331 where 383).
- **Most of the gain is the raiders' own blows.** The siege's archers shoot at the soldiers past their own crowd on the doorway and, careless, bleed out their own trollkin, captains and hexers: 5.0 a siege where 2.1. The soldiers' own kills rise by about one (4.9 to 5.8).
- **At peril 4 the rows move within the noise.**
- **With the gallery's marksdwarves the gate rarely breaks, and nothing moves beyond the noise.**

## Where the soldiers die (trace run 46774588565, two trials of each siege)

| Tile | Soldiers' deaths |
|---|---|
| (48,41), beside the doorway | 20 |
| (46,41), beside the doorway | 14 |
| (47,41), before the doorway | 6 |
| deeper in the yard | 7 |
| the doorway | 1 |

- 40 of the 48 deaths are on the three tiles that touch the doorway, struck from it.
- The squad now fills those three tiles instead of standing in one heap.
- It is still out-struck about three blows to one by the raiders crowding onto the doorway and by the archers behind them.

## What it says

A breach is lost to the raiders' numbers, not their footwork. The squad now meets the doorway as well as the rules let it, and the siege still has three or four raiders for each soldier. A broken gate is held, if at all, by the gallery's marksdwarves, who keep it from breaking (T-842).

## The checks (branch `cac1f863`)

| Check | Run | Result |
|---|---|---|
| Sweep, paired with base `5fddca1c` (run 46659523366) | 46786156928 | **cost**: deaths +4.75 (1.99 noises), living -7.75 (1.6); 4 of 80 moved, all up. One of the four is T-859's (p2-7 at shift 0, +5): the branch carries master `601ca70a`, and T-859's sweep 46661181327 moved that timeline alone |
| Sweep, paired with T-859's (run 46661181327; `5fddca1c` with T-859, the simulation of master `601ca70a`) | `npm run sweep:compare -- 46661181327 46786156928` | **trace**: deaths +3.5 (1.69 noises), living -6.5 (1.38); 3 of 80 moved, all up, all at shift 100 |
| Defence | 46786165595 | **pass**: 7.00 of 8 turned back, a soldier killed in 6.25 (master: 7.00) |
| Instrument | 46786161042 | **pass** |
| CI | 46774614549 | **pass** |

The three timelines that moved, by the deaths in their journals:

| Seed | Shift | Deaths | Where the timeline parts |
|---|---|---|---|
| three-years-p2-5 | 100 | 9 → 15 | Day 212, an ambush met at the gate with seven dwarves outside at the lock. A soldier is killed 420 ticks in that lived before; the year's later raids (days 225, 240, 277) take more |
| three-years-p2-4 | 100 | 3 → 8 | Day 63, an ambush that kills two dogs on both sides. The fortress differs from then on (wealth 15,142 and 22,552 at day 112), and its later raids, a bear and a wolf take more |
| three-years-p4-4 | 100 | 55 → 58 | Day 258, a raid on a fortress that is already losing most of its people |

- Every timeline parts at a party fighting the fortress at its gate, where the rule acts. None parts at a stuck job or a broken invariant.
- The one death the trace can pin on the rule is a soldier at the gate in p2-5's ambush. Every other moved death comes after the timelines have parted.
- The sweep job `three-years-p4-5` at shift 50 fails its invariant on both sides, as on master (T-861).
