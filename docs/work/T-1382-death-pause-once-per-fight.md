# T-1382 — The game pauses at the first death of a fight, not at every death

**Source:** the owner's decision, 2026-12-19 (decisions page), on the [fun-features](../fun-features.md) row "A pause at every death" · **Size:** S · **Needs:** — · **Status:** open

## Why

The game pauses itself at every death, which slows a massacre or a siege to a crawl.

## What to do

- Pause at the first death of a fight (a raid, a siege, an ambush, a beast attack). Later deaths in the same fight go to the log and the alert list without pausing.
- A death outside a fight (starving, an illness, an accident) still pauses as now.
- A fight ends when no hostile is on the map, or after a quiet day.
- The alert says how many have fallen since the pause.

## Decision

Made by the implementing agent on 2026-12-21, the owner away (ambiguity protocol: the most conservative reading).

- **What a fight is.** A fight is on from a blow between the fortress and a foe (the log's engagement blows, 16 § Combat log) while a hostile is on the map (a raider, a cavern or Deep creature, a wild animal in its `attack` state; a caged one does not count) and its blows come within `FIGHT_QUIET_TICKS` = 1200 (a day). It ends when no hostile is on the map, checked each game hour and at each death, or after that quiet day. A raid and a beast attack at the same time are one fight, as the log's engagement line is one.
- **Which deaths are a fight's.** A fortress dwarf killed (`killed`) or bled to death (`bled_out`) while a fight is on. Every other cause (hunger, thirst, an illness, cold, a fall, drowning, lightning, magma, a bridge) pauses as before, even in the middle of a siege: a dwarf starving during a siege is a crisis of its own. A death with no fortress blow before it (a trap, an accident) pauses.
- **The later deaths.** Each is still a danger line (red, in the log and the Alerts tab) and flashes the strip, but does not pause, centre the view or replace the pinned line: the strip keeps the line that paused until the player dismisses it.
- **The count.** "The alert says how many have fallen since the pause" is read as each later death's own line, since the line that paused is usually dismissed before the later deaths come: "Njal Ironvein has been killed by a gloam warrior. Fallen since the pause: 2." The count includes the line's own death and not the one that paused. With `auto-pause on danger` off there is no pause to count from, so the line says "Fallen in this fight: 3." (the first counted). The line keeps its death's string key, so the legend still reads it as a death and never folds it; a later death of a title holder keeps the count when its titles are named.
- **Not saved.** The fight is presentation state: a fortress loaded during a fight pauses at its next death once more, the conservative side.
- **No simulation change.** The pause is a UI clock action; nothing under `src/systems` or `src/core` changed, so no sweep.

## Progress

- 2026-12-21: code, tests, spec edits and decisions done on branch `t-alerts-death-lightning` (8f7144f62); local gates and `test/unit/render`, `test/unit/ui`, `test/golden` green (569 files), no golden moved. CI run 51000326856 started on 8f7144f62. Next: read its result; if green, the final commit with the trailers; if red, fix, run the affected tests locally, then CI once more.
