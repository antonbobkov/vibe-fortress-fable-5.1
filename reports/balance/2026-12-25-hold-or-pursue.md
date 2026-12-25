# Hold or pursue at a gatehouse mouth

**Question.** A squad of twelve in iron at the mouth of a gatehouse, in one trial at peril 2, lost eight on `hold` and one on `pursue` against the same raid. Is holding a gate the worse order?

## Expected, written before the first figure (2026-12-25)

From reading `combat/squads.ts` and `combat/index.ts`, not from any run:

- Hold is worse for the twelve in iron, by one to three dead a trial, and at peril 4 more than at peril 2. For three spears there is little in it: they mostly die either way.
- The reason I expect: a soldier takes the nearest foe in sight (14 tiles) as its target and keeps it until that foe dies or leaves perception. On `pursue` it walks to that foe and strikes it. On `hold` it stands, and when another foe comes up and strikes it, it goes on holding the far one, so it does not strike back. The arena counts such blows (`no answer`).
- With four marksdwarves behind the slits the difference is smaller, since the raid comes to the mouth and is shot there.
- Hold takes longer, and fewer raiders die.

## Answer

- Before the mend, hold was much the worse order: with twelve in iron it lost 3.7 more dwarves a raid at peril 2 (4.7 against 1.1) and 4.4 more at peril 4 (12.0 against 7.6: all twelve, in 59 trials of 60).
- The cause was a fault of behaviour. The raid's warriors come to the corner of the gatehouse and stand there on one tile. Only the two soldiers whose post touches that tile fought; the other ten stood one step behind and watched, and took the place of the dead one at a time.
- Mended by one rule, closing up (16 § Squads): a squad on hold meets together whoever comes up to one of its posts, and goes back when he is down or gone.
- After it, on fresh seeds, the two orders cost the same at peril 2 (0.9 and 1.0 on hold, 1.1 on pursue). At peril 4 hold still costs about 1.2 more (8.8 and 9.0 against 7.6 and 7.7).
- What is left at peril 4 is, by who struck the last blow, the archers, whom a squad on hold does not go after: that is the order's own price, and it was left alone.
- Three spears die on either order, before and after.

## How it was measured

`test/perf/hold_or_pursue_arena.test.ts`, over T-842's army arena: a yard with a gatehouse, its gate locked, the squads stationed at the mouth outside it, ten iron bars before it, and the raid that renown 60 draws (22 raiders at peril 2, 27 at peril 4). Each seed is played on both orders against the same raid, 60 seeds a case. Differences are paired by seed, with a 95% interval.

- Seeds 0 to 59, before the mend, both orders: runs 51763886893, 51763889705, 51763892666, 51763895386. The mend was made on these.
- Seeds 1000 to 1059, fresh: with the mend, both orders, runs 51765081381, 51765084215, 51765087120, 51765090320; hold without it (branch `t-hold-or-pursue-base`), runs 51765858559, 51765861260.

The dead are counted a day after the raid has gone, with no medic. "Left" are the raiders who left the map alive, driven off or with loot. "Time" is in ticks from the raid's arrival until it turns for home.

## Figures on the fresh seeds

| Raid, army | Figure | Pursue | Hold before | Hold after | Before less pursue | After less pursue |
|---|---|---|---|---|---|---|
| Peril 2, three spears | dwarves dead | 3.00 | 3.00 | 3.00 | 0 | 0 |
| | raiders dead | 2.38 | 1.20 | 1.65 | −1.18 ± 0.38 | −0.73 ± 0.33 |
| | loot | 19.6 | 20.8 | 20.3 | +1.2 ± 0.4 | +0.7 ± 0.4 |
| | time | 1453 | 1479 | 1469 | +26 ± 15 | +16 ± 16 |
| Peril 2, twelve in iron | dwarves dead | 1.07 | 4.72 | 0.88 | +3.65 ± 0.81 | −0.18 ± 0.24 |
| | raiders dead | 2.53 | 6.63 | 2.67 | +4.10 ± 1.03 | +0.13 ± 0.38 |
| | raiders left | 19.5 | 15.4 | 19.3 | −4.1 ± 1.0 | −0.1 ± 0.4 |
| | loot | 0 | 0.2 | 0 | +0.2 ± 0.5 | 0 |
| | time | 409 | 1249 | 409 | +840 ± 178 | 0 ± 19 |
| Peril 2, twelve and four marksdwarves | dwarves dead | 1.05 | 4.58 | 1.02 | +3.53 ± 0.66 | −0.03 ± 0.30 |
| | raiders dead | 2.57 | 7.32 | 3.07 | +4.75 ± 0.95 | +0.50 ± 0.63 |
| | raiders left | 19.4 | 14.7 | 18.9 | −4.8 ± 1.0 | −0.5 ± 0.6 |
| | loot | 0 | 0 | 0 | 0 | 0 |
| | time | 416 | 1246 | 446 | +830 ± 140 | +31 ± 37 |
| Peril 4, three spears | dwarves dead | 3.00 | 3.00 | 3.00 | 0 | 0 |
| | raiders dead | 2.00 | 1.42 | 1.32 | −0.58 ± 0.38 | −0.68 ± 0.39 |
| | loot | 22.6 | 20.4 | 21.1 | −2.2 ± 0.9 | −1.5 ± 0.9 |
| | time | 1396 | 1441 | 1429 | +45 ± 10 | +33 ± 9 |
| Peril 4, twelve in iron | dwarves dead | 7.62 | 11.98 | 8.77 | +4.37 ± 0.79 | +1.15 ± 0.83 |
| | raiders dead | 11.7 | 8.2 | 12.5 | −3.5 ± 1.1 | +0.8 ± 1.0 |
| | raiders left | 15.3 | 18.8 | 14.5 | +3.5 ± 1.1 | −0.8 ± 1.0 |
| | loot | 1.6 | 18.3 | 3.3 | +16.8 ± 1.4 | +1.7 ± 1.6 |
| | time | 1392 | 2859 | 1509 | +1468 ± 172 | +117 ± 166 |
| Peril 4, twelve and four marksdwarves | dwarves dead | 7.67 | 12.33 | 8.95 | +4.67 ± 0.76 | +1.28 ± 0.88 |
| | raiders dead | 12.2 | 16.0 | 14.0 | +3.8 ± 0.8 | +1.7 ± 0.8 |
| | raiders left | 14.8 | 11.0 | 13.1 | −3.8 ± 0.8 | −1.7 ± 0.8 |
| | loot | 0.7 | 4.4 | 0.9 | +3.7 ± 0.8 | +0.2 ± 0.7 |
| | time | 1368 | 2218 | 1448 | +850 ± 137 | +80 ± 137 |

Loot is the bars and whatever was picked up off the dead. No raid broke the gate, and nothing was wrecked in any trial: the arena has only the bars outside, so it cannot say what a raid would wreck. At peril 2 more raiders died on hold before the mend because the fight dragged on three times as long, not because it went well.

The first sixty seeds, before the mend, say the same: hold less pursue, dwarves dead, +3.58 ± 0.72 and +3.45 ± 0.65 at peril 2 (iron; with marksdwarves), +5.08 ± 0.77 and +4.47 ± 0.83 at peril 4.

## Why

Four fights at peril 2 (seeds 0 to 3; seed 0 is the trial the question came from) were counted tick by tick, and two fights read through: seed 0 on hold before the mend, and a peril 4 fight after it.

| While a foe was in reach, sum of the four fights | Before | After |
|---|---|---|
| Ticks | 4663 | 650 |
| Soldiers striking, a tick | 1.8 | 11.0 |
| Soldiers standing without a foe in reach, a tick | 7.2 | 0.8 |
| Dwarves dead | 22 | 4 |

- **One at a time, the rest idle behind: yes, and nearly all of it.** Up to fourteen warriors stood on the tile before the corner post.
- **A far foe held while a near one strikes: a real hole, but small.** I expected this to be the cause and was wrong. Of the blows that found no answer nearly all fell on soldiers who held no foe at all. The code did contradict the spec here ("it strikes what is adjacent"), so the mend covers it.
- **Dread.** Those soldiers without a foe were, in the two fights where it was looked up, under a hexer's Dread. With the locked gate behind them they have nowhere to run and stand among the warriors. They are struck so on hold more than on pursue (30 blows a trial against 2 at peril 4, after the mend). It may cost hold something at peril 4: in the 18 or 19 trials of 60 with more than five such blows it lost 1.6 and 2.9 more than pursue, in the others 1.0 and 0.5. That was looked at after the fact and proves nothing. Not changed: it is what Dread does.
- **The archers' line: at peril 4, after the mend, this accounts for about all of the remainder.** Over sixty trials archers struck the last blow on 99 soldiers on hold and 17 on pursue (twelve in iron), 1.4 a trial; warriors on 416 and 430.
- **Morale** breaks no soldier on duty, on either order.

## The rule

16 § Squads, Closing up; `src/systems/combat/close-up.ts`. While a foe on its feet stands on or beside one of the squad's posts, each member with nothing to strike from where it stands steps up beside him, four steps from its post at most and through no door, and goes back afterwards. A foe two tiles off is left to come. Shooters and casters stay and shoot. No weapon, morale or Dread number is changed, and pursue plays tick for tick as before in the six trials compared.

It does not hurt a squad on hold against a great beast at the gate (T-1593's arena, 16 trials a case, runs 51766028570 before and 51766192220 after): dwarves dead in the eight cases 1.8, 0.5, 2.1, 0.6, 3.3, 2.5, 0.3, 0.1 before and 1.8, 0.4, 1.9, 0.5, 3.3, 2.4, 0.3, 0.1 after.

## Not looked at

- A siege with its ram, a squad posted in the yard behind the gate, posts in a doorway one tile wide against a raid, a barracks as the post, and steel.
- Other values of `CLOSE_UP_STEPS` than 4.
- Two squads on one post do not count each other when they choose where to stand, so five may crowd one tile and strike more slowly for it (22 § Crowding). Counting both might gain a little.
