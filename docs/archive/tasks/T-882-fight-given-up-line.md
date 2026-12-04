# T-882 — A civilian giving up a hopeless fight has no line the player can see

**Closed:** 2026-12-03, in 9fceafa2, 5d6aa06a.

**Source:** the 2026-12-03 email screenshots (orchestrator); [T-871](T-871-frozen-fighter-p4-2.md) added `FightGivenUp` with UI "none" in the event catalog · **Size:** S · **Needs:** — · **Status:** open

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

## Measurements

- `test/unit/ui/t882-fight-given-up-line.test.ts` fails before the change (no line is made for `FightGivenUp`) and passes after.
- **Paired sweep** (`npm run sweep:compare -- 47202521929 47203485956`; base `t882-base` at `2fa9396b`, change `9fceafa2`): 0 of 80 timelines moved. Deaths 170.5 → 170.5, living 1052.75 → 1052.75. **Paired verdict: pass.** Jobs `sweep (p4-5, 50)` and `sweep (p4-4, 100)` failed master's own invariants on both sides (T-879, T-880).
- **CI** (`ci.yml` 47203491976): green, e2e 47 passed.
- Locally: lint, typecheck, content:check, strings:check, interface:check, docs:check; the t882, t871, announcements-registry, fortress, t637, t279, announcements-text, t242 and events-commands tests. Saved state does not change, so the world hashes were not rerun.
