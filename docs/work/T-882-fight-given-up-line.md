# T-882 — A civilian giving up a hopeless fight has no line the player can see

**Source:** the 2026-12-03 email screenshots (orchestrator); [T-871](../archive/tasks/T-871-frozen-fighter-p4-2.md) added `FightGivenUp` with UI "none" in the event catalog · **Size:** S · **Needs:** — · **Status:** open

## Why

Since T-871 a civilian that does no harm in 600 ticks of fighting ends the fight and leaves that foe alone for 1,200 ticks (`FightGivenUp`). The player sees only "is fighting a cave crawler" in the log and then the dwarf doing something else beside the monster, with no reason.

## What to do

- Give `FightGivenUp` a log line (combat filter), e.g. "Norna Ironvein gives up fighting the cave crawler (no blow lands)." Decide whether it is also an announcement (likely not; the fight's start is not one). Event catalog, strings, § Player-facing behavior of 16.
- A UI test that the line appears. No timeline moves.

## Decisions

- **The line** (`announce.fight_given_up`, 10 registers it, as 18 registers `HostileFled`): "Norna Thunderstair cannot hurt a cave crawler and gives up the fight." It names the dwarf by its full name and the foe as a kill line does (its own name, else its species with an article, "a creature" when it is gone; 16 § Combat log). It says the reason (the dwarf's blows cannot hurt it) without a pronoun and without "for a day", so the words do not repeat `GIVE_UP_TICKS`.
- **A note of the Combat tab** (`category: 'combat'`), as a blow and a kill are: the All tab and the strip leave it out. It is listed whatever the combat log setting, which chooses only blows.
- **Not an announcement** (no alert, no pause): the fight's start is the engagement line, an alert, and the foe's blows keep that line open while the dwarf has given up.
- Its focus and subject are the dwarf (`id`), as for any line with an `id`.
- Spec: 16 § Combat log and § Player-facing behavior, 10 § Registrations, 24 § Announcements and the log (the Combat tab's notes), the event catalog's `FightGivenUp` row.
- Saved state does not change: the line is presentation, and a log line was already saved with its category. No timeline moves.
