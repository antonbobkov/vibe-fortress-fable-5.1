# T-1390 — After a fight's first-death pause, a rout runs on unpaused until most of the fort is dead

**Closed:** 2026-12-24.

**Source:** play-test 28 (`reports/audits/2026-12-22-playtest-28.md`, finding 2) · **Severity:** decide, major (T-1382 does what it says; the outcome on a losing fight is harsh) · **Size:** S · **Needs:** a decision · **Status:** open; the owner has picked (see Decision)

## Why

T-1382 made the game pause at a fight's first death only; later deaths read "Fallen since the pause: N" and do not pause. In a fight the fort wins, that is right. Play-test 28 had two fights the fort lost:

| Site | Fight | Dwarves | Paused at | Fallen after, unpaused | Over |
|---|---|---|---|---|---|
| Deephollow (island) | Gloam ambush, Autumn 2, Year 1 | 11 | Dagr's death | 6 ("Fallen since the pause: 1 … 6") | about 27 game hours |
| Bonebrook (cold site) | Hillfolk bandits, Autumn 21–23, Year 1 | 12 | Yrja's death | 10 ("Fallen since the pause: 1 … 10") | about 2 days |

On the cold site 11 of 12 died. Hrolf was the only one left, and he then starved. The island ended in "♥ 4 dwarves: 'We drove them off.'"

Both forts were badly set up for it. The island had a squad of three and the Hearth alert raised, but no door on the hall, and the squad was outnumbered. On the cold site I had no squad and no door. My watcher script also resumed the raid's arrival pause and the first-death pause there without my reading them, which a player would not do. So the island is the clean case, and the cold site only shows the scale. A player who had just dismissed the first-death pause and resumed would be watching another corner when the rout went on. The lines flash the strip, but at 4x a day passes in a few seconds.

## What to do

Decide:

- **A. Pause again at a threshold.** Pause once more when a fight's dead reach a third of the dwarves alive at its start (or 3, whichever is more): "4 have fallen in this fight. [m] [3] sends the civilians to shelter." Then no more pauses in that fight.
- **B. Drop to 1x.** After the first pause, a later death sets the speed to 1x (no pause), so the rest of the fight plays slowly.
- **C. Keep as is.** The player chose to resume. Log this as the intended cost.

My suggestion is A: one more pause, at the point where a fight has become a rout.

## Decision

**Owner, 2026-12-24:** C, keep it: one pause, at a fight's first death. Nothing to build.

## Spec

- `docs/02-systems/24-ui-and-input.md` (§ Announcements and the log: Deaths in a fight; `FIGHT_QUIET_TICKS`).

## Tests

- A UI test: in a fight with 12 dwarves at its start, the first death pauses, the 2nd–3rd do not, the 4th pauses with the rout line, and the 5th and later do not.
