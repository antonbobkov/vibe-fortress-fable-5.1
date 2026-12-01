# Measurement: the blast trap arena with the crowd spread

**Task:** T-850 · **Date:** 2026-11-30 · **Commit examined:** the `t850-crowd-at-the-gate` branch (`53a92437`) on master `00337475` (T-834's merge) · **Kind:** re-measure of the [T-834 blast trap arena](2026-11-30-t834-blast-trap-arena.md) after a loitering party spreads round its loiter tile · **Source:** [the T-850 work file](../../docs/archive/tasks/T-850-crowd-at-the-gate.md)

## The answer

- **One keg under the crowd now takes 9 of 22** raiders (was 21 of 22), and **19 of 42** of the siege (was 34 of 42). A cask of blasting oil takes **15 of 22** (was 21). Every party still breaks and goes home, **24 of 24**: one keg in the corridor is still a strong answer, no longer a wipe.
- **Where they stand.** The raid's leader keeps its tile by the gate, (47,39), and the other 21 share the corridor's next four tiles, the rest of those within `FOLLOW_RADIUS` of it: six each on (47,38), (47,37) and (47,36), and three on (47,35). The keg's cube at (47,35) holds the last two: 6 + 3 = 9.
- **The trap beside the gate changed most.** With the crowd now up to the gate, the keg at (47,39) still blows the gate (24 of 24) but its cube holds the front of the clump: it kills **7** and knocks down 12, and the raid breaks, **repelled 24 of 24** (was looted 23 and repelled 1, 18.1 units of loot). Civilians dead **1.58** of 6, the lever-puller **0 of 24** (was 5.8 and 23 of 24): a raider or two still in reach comes through the blown gate before the party turns.
- **Unchanged:** the gate alone (withdrew 24, nothing lost), the plate (no kills, looted 17 and withdrew 7, 0.83 units), the siege without a trap (gate broken 24, every civilian dead), and the hazards (`forge2` 24 blasts by fire, `forge3` 0, `wet` 24 duds, `pair` one blast of 2 kegs and 75 tiles).

## What was run

`test/perf/t834_blast_trap_arena.test.ts` on GitHub, Measure run 46480756183 (`-f suite=perf -f file=test/perf/t834_blast_trap_arena.test.ts -f perf_env="T834_ARENA=1 ARENA_OUT=out/arena.jsonl"`), at `53a92437`: the same arena, variants and seeds as T-834's, 24 trials a variant. One JSON row a trial is in [the data](../data/2026-11-30-t850-crowd-at-the-gate-arena.jsonl).

| Variant | Outcome (24) | Raiders killed | In the blast / knocked | Gate | Loot | Civilians dead | T-834's kills |
|---|---|---|---|---|---|---|---|
| `gate` | withdrew 24 | 0 | — | held 24 | 0 | 0 | 0 |
| `keg` | repelled 24 | 9 of 22 | 9 / 7 | held 24 | 0 | 0 | 21 |
| `oil` | repelled 24 | 15 of 22 | 15 / 7 | held 24 | 0 | 0 | 21 |
| `keg_gate` | repelled 24 | 7 | 7 / 12 | blown 24 | 0 | 1.58 (puller 0) | 2.75 |
| `plate` | looted 17, withdrew 7 | 0 | 0 / 1 | held 24 | 0.83 | 0 | 0 |
| `siege` | still there at day 6, 24 | 0.79 of 42 | — | broken 24 | 0 | 6 (puller 24) | 1.1 |
| `siege_keg` | repelled 24 | 19 of 42 | 19 / 13.1 | held 24 | 0 | 0 | 34 |

Every trial of a variant gave the same kills: the arena's timeline barely varies with its seed.

## What it means

The keg is still the best single answer to a raid at a gate, at the price of the corridor, but its strength now follows the party's size and the trap's cube rather than one tile. The `keg_gate` row drops a T-834 fun feature's figures ("the trap that opened the gate": 23 of 24 looted): the gate still goes, but the raid's front is in the blast and it breaks before it can loot.

The arena was run before doors were taken out of the loiter places (`3d82a58f`); its only door is the locked gate, which the walk outward never passes either way, so its figures stand for the branch.

## The gates

- **Paired sweep** (run 46545475030 at `3d82a58f`, paired with master `00337475`'s run 46480762086): **52 of 80** timelines moved, paired deaths **+29.75** (± 16.98, 1.75 noises), living **-56.75** (± 31.75, 1.79 noises), verdict **trace**, all at peril 4. The trace is in [the work file](../../docs/archive/tasks/T-850-crowd-at-the-gate.md) § Measured: the first raid each timeline meets is unchanged (13 deaths against 12 over 48 timelines), and the movers are year-3 breakthroughs in timelines that parted later.
- **Annual instrument** (run 46545483287): pooled median 13, worst 9.25, living 154.75, verdict **pass**.
- **Defence check** (run 46545479411): raids turned back 6.50 of 8, a soldier killed 6.25, verdict **pass**.

