# T-1902 — A kill order against a beast in its cave sends them in one by one

**Closed:** 2026-12-31.

**Source:** [play-test 70](../../../reports/audits/2026-12-31-playtest-70.md), cost 1 · **Kind:** rule · **Severity:** high · **Size:** S to M · **Needs:** a measurement · **Status:** done

On Spring 21 of Year 1 two squads, two dwarves in one and one in the other, had the order to kill a cave crawler. One stood at his post, one was on a break, one was drinking. The first to arrive stood alone between two crawlers and bled to death. The other two died the next day in the same way. Three of seven dwarves, before the first goblin.

16 § Squads, Going together already has the first one wait for the others (`combat/muster.ts`). It did not help here, for two reasons to be read in the rule:

- He waits within the beast's own sight (`PERCEPTION_RADIUS`), and the wait is over when any foe goes for anybody. A crawler is awake and goes for him at once.
- Each squad waits for its own members. Two squads sent at one creature do not wait for each other.

**Proposal.** Against a cavern monster the squads gather before they set out: at the squad's post, else its barracks, else the door nearest to them on the way to the beast. All squads with the same creature first in their queue count as one party.

**Check:** an arena of three Novices with spears against two cave crawlers 30 steps off, one drinking and one on a break: dwarves dead a trial, today and with the change. The save is `out/t-playtest-70-saves/stormcrown-y1-spring16.deepholm`.

## Decided and done (2026-12-31)

The orchestrator decided: as proposed; a rescue must not be late; a fixed time, so that a sleeper holds up nobody; and the same for raiders in the open only if a measurement shows that it helps.

- The rule is 16 § Squads, Gathering first (`combat/gather.ts`). Those sent to a monster of the caverns meet at a post of theirs, else their barracks, else before the first door on the way, else where the foremost stands, and set out when all are there or after `GATHER_WAIT_TICKS` (300, six hours). All squads with the same creature first are one party. Nobody waits for one who sleeps, lies in hospital or is down. When a foe goes for anybody of the hall, or one of the hall is in the awake beast's sight, they go at once.
- The panel says "They gather first, then go in together.", "2 gathered, waiting for the others" and "1 on the way to gather". The words of T-1886 ("They come one by one ...") stay away while they gather, and come if they set out far apart all the same.

**Measured** (`test/perf/t1902_gather_arena.test.ts`, run 52975294775, 300 fights a row, the same seeds with and without, soldiers scattered in the hall; dwarves dead a fight, a day after it, no medic; the difference with its 95% interval):

| Sent | Against | Before | 200 ticks | 300 ticks | 400 ticks | 300 against before |
|---|---|---|---|---|---|---|
| 3 Novices with spears, two squads | 2 crawlers | 1.72 of 3 | 1.32 | 1.24 | 1.23 | -0.48 ± 0.08 |
| the same, one squad | 2 crawlers | 1.47 of 3 | 1.27 | 1.23 | 1.23 | -0.24 ± 0.08 |
| the same, one squad, a cave behind a passage | 2 crawlers | 1.41 of 3 | 1.28 | 1.24 | 1.23 | -0.17 ± 0.08 |
| the same, one squad | 1 crawler | 0.84 of 3 | 0.72 | 0.69 | 0.69 | -0.15 ± 0.06 |
| 5 Novices in iron | troll | 0.66 of 5 | 0.53 | 0.44 | 0.42 | -0.22 ± 0.07 |
| 10 in iron, two squads | troll | 0.34 of 10 | 0.17 | 0.14 | 0.15 | -0.20 ± 0.06 |
| 5 in iron | 2 crawlers | 0 | 0 | 0 | 0 | 0 |
| 3 with spears, one of the hall beside the beast | 2 crawlers | 1.15 of 3 | 1.16 | 1.16 | 1.16 | +0.01 ± 0.05, first blow at the same tick |

300 is as good as 400 and better than 200. In the rescue the dwarf beside the beast died in every fight, before and after: the crawlers are on him before anybody can come.

**Raiders in the open: no.** The same rule for a kill order against a raid on its way to the hall (300 fights a row): 5 Novices in iron against 6 raiders 1.20 and 1.19 dead (-0.01 ± 0.10), 5 Skilled against 10 raiders 2.94 and 3.04 (+0.10 ± 0.20), 10 in two squads against 10 raiders 3.35 and 3.29 (-0.06 ± 0.21), and no civilian saved either (+0.11 ± 0.22 in the second). Nothing to propose.

**The paired sweep** (T-1902 and T-1903 together, run 52996081075, the twelve long halls of nine years, base `a5cb10735` and this branch in the same jobs): six halls played to the last hash the same, six parted. Dead a hall 15.1 before and 17.0 after, +1.92 (-2.92 to 8.58): nothing is shown, and harm is not ruled out. The rise is one hall, p4-1 (15 to 49 dead, spread over the raids of eight years); the other eleven went from 15.1 to 14.1. No hall was lost. Dwarves at the end 79.3 and 79.3, wealth in Year 9 339 and 321 thousand (-49.6 to +8.0), tick the same. One broken rule after and two before, all of the known kind (`dwarf.frozen-2d`, Work of inspiration).

The rise in p4-1 was looked at in [T-1903](T-1903-the-crossbow-to-who-can-shoot.md): chance, and not by this rule. **The script of the long halls sends nobody against a monster of the caverns, so this rule never acted in any of its games, and no sweep of it, this one too, says anything about T-1902.** What is known of it is the arena above, the unit tests and one play in the browser.
