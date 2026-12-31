# T-1889 — A fight stops the game again and again with nothing left to order

**Closed:** 2026-12-30.

**Source:** [play-test 67](../../../reports/audits/2026-12-30-playtest-67.md), finding 4 · **Kind:** interface · **Severity:** medium · **Size:** S to M · **Status:** done

Two cases, both seen several times in Years 5 and 6.

1. **Below.** "A cave crawler is fighting Ulrik Ashstone in cavern 1" stops the game. A guard stands there, on my order, for just this. Up to eight stops in three hours of game time.
2. **Under the Hearth alert.** Each wounded dwarf shut outside stops the game once more, though the only order left has been weighed and refused.

**Proposal:** a fight stops the game when it begins and when one of ours dies in it. What happens between goes to the log. A fight of guards at their post does not stop it at all unless one of them falls.

**Check:** count the stops in `s23-wi15-Y5-after-feast` and the days after it, before and after.

## Picked

As proposed, by the orchestrator (2026-12-30).

## Progress

Done on `t-fight-words` (2026-12-30). The rule is in 24 § Announcements and the log, *A fight stops the game* and *Deaths*.

- A fight stops the game when it begins, once more when it comes into the halls, and at the first death in it. The rest goes to the log.
- Fights are told apart by who fights and where. Another beast, another party, or a foe more than `FIGHT_NEAR_TILES` away is another fight with its own stops and its own first death. So is the same beast of the caverns when it finds somebody else after the line has closed.
- Soldiers on duty within `GUARD_TILES` of their post: no stop, until one of them falls or somebody who is no guard is in it.
- Wounded shut outside: one stop for an alarm, not one for each dwarf.
- The player's own settings for what stops the game stand over all of it.

**The stops counted** with `test/perf/t1889_fight_stops.test.ts` (each save played on with no order given; the worlds came out the same before and after, but for `s00`, which has three bars of deepsilver in store, T-1890):

| Played on | Saves | Before | After |
|---|---|---|---|
| no order: `s23` for 12 days, eleven others for 3 | 12 | 31 | 33 |
| no order, 3 days | 11 | 14 | 14 |
| the Hearth alert and every squad on Active, 2 days | 6 | 32 | 23 |

- `s23-wi15-Y5-after-feast` stops four times before and four times after: a fight begins, comes into the halls, the Thane dies of it, and five hours later the same beast has somebody else, who dies too. Each is worth its stop.
- The eight stops in three hours were not found again on any save. The likely cause is the play-test's driver, not the game: the driver of an earlier play-test stops at each new danger line of the log, and a fight's line is written anew all the time. The driver of play-test 67 itself was not looked at.
- What did stop it again and again is the second case: `s06-sp3-horde` went from 12 stops to 4, the other eight were one wounded dwarf after another.
- Gone besides: three beginnings of fights of guards at their post. New: four first deaths, each in a fight that used to be counted together with another one.

**Not measured:** `FIGHT_NEAR_TILES` and `GUARD_TILES` are chosen, not measured. The counts are of saves played on without a player.
