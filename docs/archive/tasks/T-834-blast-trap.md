# T-834 — Deep powder P6: the blast trap

**Closed:** 2026-11-30, in 23358f22.

**Source:** [Deep Powder and Sealed Vaults design](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** T-830 · **Status:** open

## Why

A keg wired to a lever is a strong defence that also destroys the corridor it fires in (design § 9, question 7).

## What to do

- A keg or cask wired through a mechanism to a lever; set off on command.
- Defence arenas and the defence check (`suite=defence_seeds`).

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **One keg a trap, a row of its own.** `blast_trap` (Build › Traps) takes 1 mechanism and 1 item tagged `keg`: a powder keg (3×3×3) or a cask of blasting oil (two kegs, 5×5×3). A building's input count is fixed, and one keg already downs a corridor's crowd (arena); a bigger blast is two traps side by side on one lever, which go off as one chain of their kegs.
- **Any signal sets it off, through the link machinery that exists.** A lever pulled either way, or a plate's first edge, reaches it as it reaches a door: after `LINK_DELAY_TICKS`, applied by 14 (`MechanismToggled { newState: 'fired' }`), and 19, which owns traps, fires it. No new delay or fuse: the trap is the player's charge laid in advance, and the hour's fuse is for a charge packed in rock with its miner beside it.
- **Never underfoot.** It is registered as a trap (so the trap panel, rearming and taking it apart work as for the others), but a creature's step does nothing; a plate linked to it is the step trigger.
- **03's one blast.** A `cube` of its kegs centred on the trap's tile and standing on its level, `cause` `trap` (new), `byId` 0, announced as an alert (`announce.blast_trap`). The trap, its corridor's walls, a door or a bridge in the cube go with it, by 03's and 14's existing rules.
- **The drawbacks are a lying keg's, not a packed charge's.** Fire within `POWDER_FIRE_RADIUS` or a tile at `POWDER_IGNITE_C` sets it off at once (`cause` `fire`); water at level 1 or more on its tile spoils a powder keg in it (not a cask) to `KEG_WET_POWDER` wet powder on the tile (`PowderSpoiled`), and the trap is `spent` until a mechanic rearms it with a new keg (`autoRearmTraps`). No misfire: nothing is packed into rock, and the misfire is the packing's. 19 checks its armed blast traps each tick from the same `terrain/powder.ts` rules; a fortress with none looks at nothing.
- **A spent trap set off is a dud, and says so** (`TrapTriggered { creatureId: 0, kind: 'blast', outcome: 'dud' }`, an alert: "A blast trap was set off, but it holds no dry powder. Nothing happened."). A trap whose keg another blast took this tick is spent silently, so two traps on one lever tell one blast and no dud.
- **Chains reach it.** A trap's keg is installed, on no tile, so 03's chain asks 19 (`defense.trapLoadAt`) for the kegs of an armed blast trap on each tile it looks at, and spends them.
- **The same glyph as the other traps** (`^` `trap_gray`): the map draws every trap alike today.
- **The arena ran on GitHub** through an `arena` suite this branch added to Measure; master's `perf` suite (T-824) does the same, so the branch takes master's workflow and the arena runs as `-f suite=perf -f file=test/perf/t834_blast_trap_arena.test.ts -f perf_env="T834_ARENA=1 ARENA_OUT=out/arena.jsonl"`.

## Measured

- Arena (`test/perf/t834_blast_trap_arena.test.ts`, 24 trials a variant, Measure run 46382722819; [report](../../../reports/audits/2026-11-30-t834-blast-trap-arena.md)): a peril-2 raid of 22 and siege of 42 at a locked gate wait in a crowd on one tile; one keg's trap under it, pulled when half stand in its cube, kills 21 of 22 and 34 of 42, every party broken (24 of 24); a cask kills the same 21 and takes 10 wall tiles against 6; beside the gate the trap catches the leader, blows the gate, and the raid loots 18 units and kills 5.8 of 6 civilians (23 of 24); on a plate at the corridor's mouth it fires on the vanguard and kills none. Without a trap the raid withdraws with nothing and the siege breaks the gate and kills every civilian. A forge 2 tiles off sets the trap off 24 of 24, 3 tiles off 0; water spoils it 24 of 24 and the pull is a dud; two traps on one lever make one blast of 2 kegs, 24 of 24.
- Paired sweep against master `05ed2f68` (run 46355251879): run 46381846505 at `682f3526`, **0 of 80 timelines moved**, paired deaths 0, living 0, `pass`.
- Annual instrument: run 46381850108, pooled median 13, worst 9.75, living 154.88, `pass`.
- Defence check (`defence_seeds`): run 46381854222, turned back 5.75 of 8 (rule 5), a soldier killed 5.50 (rule 4), `pass`.
- CI: run 46431020814 at `1e7ae7f7` (before the merge with master `21647342`): 5,268 unit tests and 47 e2e passed.

## Follow-ups

- [T-850: the crowd at the gate](../../work/T-850-crowd-at-the-gate.md)
