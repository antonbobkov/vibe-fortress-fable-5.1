# T-NEW — "Bleeding and there is no bandage or cloth: buy them" with Cloth 5 on the top bar, while ten dwarves bleed out

**Source:** play-test 29 (`reports/audits/2026-12-22-playtest-29.md`, finding 1) · **Severity:** major (most of a fort bled to death; the alert sent the player to the wrong cure) · **Size:** S–M · **Needs:** a decision · **Status:** open

## Why

The default start (`deep-327-1`), Autumn 21–23, Year 1: two Hillfolk bandits against 12 dwarves, a squad of three with one weapon, no door. I played the raid three times from the same save:

| Replay | Alert and squad | Dead |
|---|---|---|
| 1 | Hearth, the squad Active | 11 of 12 |
| 2 | Calm, the squad Active | 11 of 12 |
| 3 | Calm, all 12 dwarves in two Active squads | 2 |

In replays 1 and 2 most of the dead were not killed outright. They were wounded, "needs care", and bled to death hours later: Olav, Thorin, Sigurd, Dagr, Valdis and Ingrid within a day of each other. On Autumn 22 h10 the log said:

> Olav Runebeard is bleeding and there is no bandage or cloth: buy them from a caravan, or weave cloth at a loom.
> Vigga Wolftongue is bleeding and there is no bandage or cloth: buy them from a caravan, or weave cloth at a loom.

The top bar said Cloth 4–5 all through. Stocks had 15–18 textile. The hospital was two tiles ("Hospital #1 … is full", see the hospital work file). Every dwarf had the medicine labor (labors at their defaults), but most were sheltering, fighting or wounded.

Code read: `dressingLack` (`src/systems/health/tick.ts`) says `no_dressing` when `countAvailable` of bandages and cloth is 0. Each `stop_bleeding` job reserves its dressing when it is made, before a carer takes it. With ten bleeding at once and a few carers, the first jobs hold all the cloth and wait for a carer, and every later bleeder gets "no bandage or cloth: buy them". The cloth is there; the carers are not. Play-test 28 saw the same line with Cloth 5 on Bonebrook (its T-1373 row).

A player who reads it orders cloth from a caravan that is not coming, while the real cure is more carers now: the Hearth alert keeps civilians away, and a squad member does not tend wounds.

## What to do

Decide:

- **A. Say what is short.** When the dressings exist but are held by other bandaging jobs, the line says so: "Olav Runebeard is bleeding: the 5 cloth are held for 5 others, and no one is free to bandage. More dwarves with the Medicine labor [l] help." Keep "buy them" for a fortress with none at all.
- **B. Reserve later.** A `stop_bleeding` job takes its dressing when a carer claims it, not when it is made. Then any free carer can use any cloth, and the "none" line is only true when there is none. This is a simulation change and needs a paired sweep.
- **C. Both.**

My suggestion is A now. B may change who lives in a fight, so it needs a sweep first.

## Spec

- `docs/02-systems/17-health-and-medicine.md` (§ Patients and hospitals, dressings; § Death and corpses, why a dwarf was not bandaged).
- `docs/02-systems/24-ui-and-input.md` (§ Announcements: `announce.no_dressing`).

## Tests

- A UI test: with 5 cloth reserved by 5 waiting `stop_bleeding` jobs and a sixth dwarf bleeding, the line names the held cloth and the carers, not "buy them".
- If B: a system test where a free carer bandages a second bleeder with cloth reserved for a first whose carer has not come, and a paired sweep.

## Noted with it

The rout itself (deaths 1 … 10 "since the pause" in replays 1 and 2) is T-1390's, which waits for the owner.
