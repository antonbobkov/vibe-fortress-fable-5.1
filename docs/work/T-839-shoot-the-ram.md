# T-839 — Marksdwarves shoot the ram crew

**Source:** T-822 (the purposeful ram), its arena · **Size:** S · **Needs:** T-822 · **Status:** open

## Why

The design's answer to the ram is "a kill corridor with fortifications: the ram crew are big, slow and unarmoured. Kill one of the crew and the ram is dropped." In T-822's ram arena two Skilled marksdwarves in iron, each behind a fortification two tiles from an iron gate, never hurt the crew in 24 sieges: 16's targeting has them shoot the nearest foe (the siege's archers, who shoot back), 43 of the 48 fell, and the gate broke in 22 (the other two sieges broke on morale). A player cannot tell a squad to shoot the ram.

## What to do

- Decide how a player reaches the crew: a squad's kill order on a creature already exists or not (16 § Squads); if not, a target preference for ranged squads that favours a breaker at work (`Hostile.breakingDoorId` set), or a "shoot the ram" order.
- Re-run the ram arena's `iron+marks` variant (`T822_ARENA=1 T822_KINDS=iron+marks`, `test/perf/t822_ram_arena.test.ts`) and report the crew's deaths and the gates broken.
