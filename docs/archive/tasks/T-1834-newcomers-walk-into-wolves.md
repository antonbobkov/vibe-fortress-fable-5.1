# T-1834 — Newcomers wait for bandits and walk into wolves

**Closed:** 2026-12-27.

**Source:** play-test 61 (`reports/audits/2026-12-27-playtest-61.md`), finding 4 · **Kind:** bug · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Twelve newcomers waited until the bandits had gone, then walked on to the map beside ten wolves the hall had listed as "far" since midwinter. Three died before they reached the door.

## Cause

`Immigration.danger` knows parties only: a raid, a siege, bandits, a sprung ambush.

## Decision

- The way each of them would walk is looked over for what hunts dwarves (`immigration/way-in.ts`). They come by edge tiles whose way is clear, on their own side of the map first, then on another. With none they wait, looking each hour, for `HUNTER_WAIT_DAYS` at most, and the log and the Population panel say for what.
- A Thane on the way to a supper waits for the same, but for the last day he can. The other guests and the snowed-in traveller appear at the door and walk no way.
- A caravan is other code (20): it comes with guards and waits only for a road that is held. Left as it is.

## Checked

Replay from `s14-sp1-y5-bandits`: all twelve come in by a clear way when the bandits have gone, and none of them dies in the four days after.
