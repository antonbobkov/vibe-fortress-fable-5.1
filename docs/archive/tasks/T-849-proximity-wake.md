# T-849 — A cavern's sleepers wake unannounced when a dwarf comes within 12, through rock

**Closed:** 2026-12-02, in 0f0b3dae, fe9d958f, 9eb8274a.

**Source:** [T-847](T-847-sunken-halls-stalker.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

18's proximity wake (`checkProximityWake` in `threats/caverns.ts`, `MONSTER_WAKE_RADIUS` 12) wakes every sleeping cavern monster when a dwarf comes within 12 tiles of it (Chebyshev, any level, through rock), and emits nothing. Its comment named only the trait creatures (`wyrm_roost`'s wyrm, `sunken_halls`' stalker), but it has always applied to the caverns' initial sleepers as well, and 18 did not describe it until T-847 wrote it down as the code does it. So a miner digging within 12 of an unbreached cavern wakes its monsters, and when the cavern is breached later they are already awake and `CavernBreached` announces none of them ("Repeated breaches do not announce monsters that are already awake"). The player never hears that cavern's monsters have come.

## What to do

- Decide whether the caverns' sleepers should wake by proximity at all, or only the spawn list's creatures (the wyrm in its roost, the halls' stalker), as the comment suggests. Either way, a cavern monster that wakes before its cavern is breached should still be announced once it can walk to the fortress.
- The three-year script mines near caverns, so either change can move the sweep: measure it with a paired sweep and the instrument, and trace the largest movers.
- A unit test: an unbreached cavern's sleeper with a dwarf 11 tiles off through rock, and the line the player gets when that cavern is breached.

## Decisions made in the work

- **Only the spawn list's sleepers wake by a dwarf near** (`Hostile.wakesNear`, set by `spawnTraitCreatures` on an entry laid asleep: `wyrm_roost`'s wyrm, `sunken_halls`' stalker). That is where the wake is the point: whoever digs toward the roost or the halls' vault rouses what lies there, as the trait rows say. A cavern's own sleepers wake only by its breach or a blast, as 18 said before T-847, so a miner digging near an unbreached cavern no longer wakes it and its breach comes with its monsters' line. The orchestrator's leaning, taken.
- **A cavern monster that wakes before its cavern is breached is heard at the breach.** It makes no line when it wakes (it cannot walk to the fortress), is marked `Hostile.unheralded`, and its cavern's breach emits its `MonsterSpawned` with the sleepers it wakes, once. This covers the roost's wyrm woken by a dwarf near, and a cavern's sleepers woken by a blast before the breach, whose blast line the announcer dropped as unreachable and whose breach then said nothing. A blast after the breach, and a guardian of no cavern, are as before. The blast wake and the proximity wake ask 03's `cavernBreached`.
- **Older saves.** A sleeping guardian (a hostile with a `home`: the halls' stalker) loads with `wakesNear`, so it still wakes by a dwarf near. An older save's roost wyrm has no flag and wakes at cavern three's breach, with its line.
- **A monster in a sealed pocket of a breached cavern** still makes no line when the pocket is dug open: outside this task, [T-860](../../work/T-860-sealed-pocket-monsters-unheard.md).

## Measured, and the decision (adopted)

- **Paired sweep** 46626813909 (`9eb8274a`) against 46659523366 (`5fddca1c`): every timeline moves (80 of 80), since a cavern monster that no longer wakes no longer draws from 18's stream as it wanders. Deaths +8.75 (0.52 noises), living +10 (0.49 noises), deaths rose in 32 seed-shifts and fell in 21 (1.51 noises): trace. Peril 4 carries the rise: +17 deaths pooled, 18 seed-shifts up, 6 down.
- **Traces** (p4-1/100, p4-3/50, p4-4/150; runs 46783059003, 46783062910, 46783066746 against 46783070236, 46783074551, 46783078845): no dwarf is killed by a cavern monster on either side, and a cavern monster in an unbreached cavern strikes nothing and is struck by nothing. Every extra death is a raid, siege or ambush kill. The timelines part early (the raid days differ from the first weeks), and the change's losses come in a few large raids. The raid load is unchanged across the 24 peril-4 pairs: raid-party members 2767 → 2782.
- **Placebo** (branch `t849-placebo`, `18237062`: `37a83c33` plus one extra draw on 18's stream at generation, nothing else; never merged). Its sweep 46831750832 against 46773045487 on `37a83c33`: 55 of 80 moved, peril 4 deaths **+24** (114.25 → 138.25), living −37.25 (−1.51 noises): trace, from a change that does nothing. So a re-rolled threat stream alone moves peril 4 as much as this task did; the cost is the stream, not the sleepers.
- **Decision: adopted.** The sleepers' wake is a design fix with no fighting role, and its sweep cost is the size of a placebo's. The placebo also says master's timelines are lucky at peril 4 (each adopted change had to pass on them), which [T-867](../../work/T-867-placebo-calibration.md) takes up.
- **Instrument** 46626799071 against 46626793587: every shift row identical, pass.
