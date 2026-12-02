# Measurement: the blast trap arena

**Task:** T-834 · **Date:** 2026-11-30 · **Commit examined:** the `t834-blast-trap` branch on master `05ed2f68` (T-833's merge) · **Kind:** measurement of the blast trap (a keg or a cask of blasting oil wired through a mechanism to a lever or a plate) as a defence, and of its hazards · **Source:** [the T-834 work file](../../docs/archive/tasks/T-834-blast-trap.md), the [Deep Powder design](../designs/2026-11-28-deep-powder-and-vaults.html) § 1, § 9 (question 7), § 10 (P6)

## The answer

- **Against a crowd, one keg is a massacre.** A party at a locked gate waits for its leader in a crowd four tiles behind it, all on one tile of a corridor one wide. A blast trap with one powder keg under that crowd, its lever pulled once half the party is in its cube, kills **21 of 22** raiders and **34 of 42** of a siege with its ram, and every party breaks, **24 of 24**. A cask of blasting oil (5×5×3) kills the same 21 and takes 10 of the corridor's wall tiles against the keg's 6.
- **The price is the corridor, and the gate if it is close.** After the blast the corridor is three wide there and open above. A trap beside the gate catches only the leader and blows the gate: the raid walks in, carries off **18.1** units of loot and kills **5.8 of 6** civilians and the lever-puller in **23 of 24**.
- **A plate fires too early.** A plate at the corridor's mouth sets the trap off `LINK_DELAY_TICKS` after the first raider steps on it: the leader is past and the crowd has not come. It kills **no one**, knocks down one, and opens the corridor's walls, so 17 of 24 raids then loot a little (0.8 units).
- **Without a trap** the same raid finds the gate locked and goes home with nothing (24 of 24 withdrew, nothing lost); the siege's ram breaks the gate and every civilian dies (24 of 24).
- **Hazards.** A forge whose nearest tile is 2 tiles from the trap sets it off on its own, **24 of 24** (`cause` `fire`); at 3 tiles, **0 of 24**. Water on the trap's tile spoils its keg, **24 of 24**, and the lever then gives a dud, **24 of 24**. Two traps side by side on one lever go off as **one** blast of 2 kegs, 75 tiles, both traps gone and no dud, **24 of 24**.
- **The sweep does not move:** **0 of 80** timelines, paired deaths 0 and living 0, `pass`. The three-year script builds no blast trap.

## What was run

`test/perf/t834_blast_trap_arena.test.ts` on GitHub (Measure run 46382722819, the branch's `arena` suite, at `365f9efe`; on master's workflow the same is `-f suite=perf -f file=test/perf/t834_blast_trap_arena.test.ts -f perf_env="T834_ARENA=1 ARENA_OUT=out/arena.jsonl"`), 24 trials a variant on seeds `t834-<variant>-<i>`, the flat test map through the real tick loop. One JSON row a trial is in [the data](../data/2026-11-30-t834-blast-trap-arena.jsonl).

The gate: a yard closed by a wall (x 38..56, y 40..54), its iron gate locked at (47,40), a corridor one wide running north from it to (47,31) between two walls, ten iron bars and six civilians in the yard, a lever at (47,46) with a dwarf beside it. The party is the threats system's own make for a fortress of renown 60 in a peril-2 region (schedule peril 3, Year 5), as T-842's arena: a raid of 22, a siege of 42 with its ram, from the north edge. The player's hand: one pull, when half the party still standing is in the cube, after a quarter of a day of loitering, or when the gate is struck (in practice the gathering crowd, 490 to 635 ticks after the party arrives).

| Variant | Trap | Outcome (24) | Raiders killed | In the blast / knocked | Gate | Loot | Civilians dead | Corridor wall tiles gone |
|---|---|---|---|---|---|---|---|---|
| `gate` | none, raid | withdrew 24 | 0 | — | held 24 | 0 | 0 | 0 |
| `keg` | keg at (47,35) | repelled 24 | 21.0 of 22 | 21 / 1 | held 24 | 0 | 0 | 6 |
| `oil` | cask at (47,35) | repelled 24 | 21.0 | 21 / 1 | held 24 | 0 | 0 | 10 |
| `keg_gate` | keg at (47,39), beside the gate | looted 23, repelled 1 | 2.75 | 1 / 0 | blown 24 | 18.1 | 5.8 (puller 23) | 4 |
| `plate` | keg at (47,35), plate at (47,31) | looted 17, withdrew 7 | 0 | 0 / 1 | held 24 | 0.8 | 0 | 6 |
| `siege` | none, siege | still there at day 6, 24 | 1.1 of 42 | — | broken 24 | 0 | 6 (puller 24) | 0 |
| `siege_keg` | keg at (47,35) | repelled 24 | 34.0 of 42 | 34 / 1.75 | held 24 | 0 | 0 | 6 |

From the pull to the blast: 132 ticks (the dwarf's walk and pull, and `LINK_DELAY_TICKS` 100). No fortress creature was hurt by any blast.

The hazards, a trap in a corridor cut in granite at z 25 (24 trials each): `forge2` blasted 24 (`fire`, 1 keg), `forge3` 0 (armed 24); `wet` spoiled 24, blasted 0, dud 24, spent 24; `pair` 1 blast of 2 kegs and 75 tiles, no dud, both traps gone, 24 of 24.

## What it means

The trap does what the design asked: a strong defence that destroys the corridor it fires in. Its strength comes from the party's crowd: every member but the leader waits on one tile, so a 3×3×3 cube holds them all. That crowding is the threats AI's, not the trap's, and it makes any area weapon at a locked gate devastating; it is logged as a follow-up for the owner's view ([T-850: the crowd at the gate](../../docs/archive/tasks/T-850-crowd-at-the-gate.md)). The trap's costs are real but paid once: the keg (a season of nitre and a barrel, or a cask from a caravan), the corridor (a hall three wide afterwards, where the next party walks in abreast), and the judgement of where and when: beside the gate it opens the fortress, and on a plate it fires on the vanguard.

## The gates

- **Paired sweep** (run 46381846505 at `682f3526`, paired with master `05ed2f68`'s run 46355251879): **0 of 80** timelines moved, paired deaths 0 (± 0), living 0 (± 0), verdict **pass**; pooled 139 deaths, 1,078.25 living.
- **Annual instrument** (run 46381850108): pooled median 13, worst 9.75, living 154.88, verdict **pass**.
- **Defence check** (run 46381854222, eight seeds at eight cadences): raids turned back 5.75 of 8 (rule 5), a soldier killed 5.50 (rule 4), verdict **pass**.
