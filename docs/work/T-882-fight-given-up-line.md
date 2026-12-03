# T-882 — A civilian giving up a hopeless fight has no line the player can see

**Source:** the 2026-12-03 email screenshots (orchestrator); [T-871](../archive/tasks/T-871-frozen-fighter-p4-2.md) added `FightGivenUp` with UI "none" in the event catalog · **Size:** S · **Needs:** — · **Status:** open

## Why

Since T-871 a civilian that does no harm in 600 ticks of fighting ends the fight and leaves that foe alone for 1,200 ticks (`FightGivenUp`). The player sees only "is fighting a cave crawler" in the log and then the dwarf doing something else beside the monster, with no reason.

## What to do

- Give `FightGivenUp` a log line (combat filter), e.g. "Norna Ironvein gives up fighting the cave crawler (no blow lands)." Decide whether it is also an announcement (likely not; the fight's start is not one). Event catalog, strings, § Player-facing behavior of 16.
- A UI test that the line appears. No timeline moves.
