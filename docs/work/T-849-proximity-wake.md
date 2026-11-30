# T-849 — A cavern's sleepers wake unannounced when a dwarf comes within 12, through rock

**Source:** [T-847](../archive/tasks/T-847-sunken-halls-stalker.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

18's proximity wake (`checkProximityWake` in `threats/caverns.ts`, `MONSTER_WAKE_RADIUS` 12) wakes every sleeping cavern monster when a dwarf comes within 12 tiles of it (Chebyshev, any level, through rock), and emits nothing. Its comment named only the trait creatures (`wyrm_roost`'s wyrm, `sunken_halls`' stalker), but it has always applied to the caverns' initial sleepers as well, and 18 did not describe it until T-847 wrote it down as the code does it. So a miner digging within 12 of an unbreached cavern wakes its monsters, and when the cavern is breached later they are already awake and `CavernBreached` announces none of them ("Repeated breaches do not announce monsters that are already awake"). The player never hears that cavern's monsters have come.

## What to do

- Decide whether the caverns' sleepers should wake by proximity at all, or only the spawn list's creatures (the wyrm in its roost, the halls' stalker), as the comment suggests. Either way, a cavern monster that wakes before its cavern is breached should still be announced once it can walk to the fortress.
- The three-year script mines near caverns, so either change can move the sweep: measure it with a paired sweep and the instrument, and trace the largest movers.
- A unit test: an unbreached cavern's sleeper with a dwarf 11 tiles off through rock, and the line the player gets when that cavern is breached.
