# T-1880 — Soldiers at their posts below hold the front gate open

**Closed:** 2026-12-30.

**Source:** [traps in the first years](../../../reports/audits/2026-12-30-traps-in-the-first-years.md), the one thing not followed up · **Kind:** fault · **Severity:** high where it happens · **Size:** S · **Needs:** nothing · **Status:** done

Craghearth (peril 1, 31 dwarves, save `A08-raid-warned` of play-test 53). A raid of eight and its captain comes; the player does what the danger line says, Hearth and every squad on Active. 14 dwarves die (12 to 20). With no squads at all nobody dies.

## What happens, step by step

The hall has three doors on *Lock on alert*: the front gate on level 27, a door on the stair below the hearth hall on level 20, and one on level 17, before the squads' posts. The hearth is on level 24, between them.

| Tick (50 an hour) | With squads | Without |
|---|---|---|
| 0 | Hearth. Nobody is outdoors. The eleven soldiers walk down to their posts on level 17 | the same dwarves are civilians and come up into the hall |
| 268 | the gate stands open | the gate locks; so does the door on level 20 |
| 400 | the captain, ahead of his eight, walks in at the gate | all nine stand before a locked door |
| 408 | all three doors lock, at the end of their grace. The captain is in the hall with the civilians, his eight outside, the soldiers below behind their own locked door | |
| 489 to 5,000 | he kills them one after another as they come near him. No soldier ever reaches him: "duty", at post, seven levels down | the raid goes home |

So no soldier goes out, and nobody holds the doorway. **A door waits while a dwarf is outside it (19 § Hearth alert retreat), and "outside" was everybody whom the hearth does not reach with the doors shut.** The soldiers below are beyond the door on level 20, so they counted as outside the front gate too, as long as the doors between stood open. They stay below by order, so the gate waited out its whole grace of 400 ticks.

A civilian in the cellar does the same, but he comes up and is home in time.

## The mend

A dwarf holds a door open only if that door can lie on his way home. Whoever is behind another of the alert's doors, on ground that the shut doors part from this door's outside, does not hold this one. Unchanged: a dwarf on the hillside or in a gate's vestibule; one in a cellar that also has an open way out (both doors wait for him); a hall with one such door.

It does not touch T-1858 (help inside the doors) nor T-1871 (doors opened in a raid), and no order of the player's.

## The plan of the measurement

Written on 2026-12-30, before the first run. Seen before it: the numbers of T-1879, and Craghearth once with the mend (nobody dead).

**The fights.** Every saved ambush, raid and siege there is, each once: the 340 of `t-open-door-states`; the 424 `traps_*` and `plain_*` and the 22 `hand_*` of `t-traps-states`. 786 in all. None is left out and none is added.

**Two ways of playing them:** `d`, as the danger line says (Hearth, every squad on Active, no orders, till the party is gone); and for the script's halls `h`, the script's own orders, its all-clear held back till the party is gone.

1. *How common is it?* Each fight twice in each way, with its squads and with them disbanded. "Soldiers cost clearly more" is one dead or more on average than without. For each such fight the cause is read from what is written down: when each door locked and who held it (somebody really outside, somebody behind another door, somebody in the doorway), when raiders were first under a roof, who died, soldier or not, and where.
2. *What does the mend do?* In each fight it is written down whether the mend would have judged any door otherwise at any look. Where it never would, the fight is the same and counts as no change. Where it would, the fight is played six times with the mend and six without, with the same moves of combat's chance.

**The numbers that decide.** All of the hall who die, with the mend less without it, a party, over all states; the interval is the middle 95 % of 10,000 draws of whole halls. It goes in if

1. on Craghearth's save fewer die with it than without, over eight fights each way;
2. in each way of playing the upper end of the interval is below +0.1 (one more death in ten parties);
3. fights that cost ten or more, and those that cost half the hall or more, each rise by no more than 1 in 100;
4. those who die under the open sky do not rise by 0.05 a party or more at the upper end: the gate must not shut on people who are out.

Else it stays off `t-soldiers-door`. If it acts in too few fights to say anything of an average, it goes in on numbers 1, 3 and 4 and on its test, and the report says how few. If it acts in the script's halls at all, a pair of sweeps is played too.

Given apart, and deciding nothing: ambushes, raids and sieges; soldiers and others; the worst fight.

**The sweep**, written down on 2026-12-30 after the fights and before the sweep's first run. The mend acts in one of the script's fights (p2-6, an inner door that locks earlier), so the twelve halls of the base are played nine years on 67a18e944 and with the mend, both in one run, since the base of 12-29 was played by the older script. Halls the mend never reaches come out the same to the last tick. It stops the mend if the change in deaths, over the halls, is above zero with its whole interval, or if a hall breaks a rule or a loaded game goes another way with it and not without.

## What came out

Run 52741965484, on `t-soldiers-measure` (a branch never to be merged): 6,240 games, none failed. Craghearth's eight fights each way were played on this machine.

**The mend.** Craghearth: 9 to 20 dead in eight fights without it, none in eight with it. Nobody who died was a soldier. The gate locks at tick 198 and not at 408, the captain still outside.

| All 786 fights, with the mend less without | `d` | `h` | Allowed |
|---|---|---|---|
| Fights where it acts | 3 | 1 | |
| Dead, a party | −0.02 (−0.06 to 0.00) | 0.00 | upper end below +0.1 |
| Fights that cost ten or more, in 100 | −0.1 (−0.4 to 0.0) | 0.0 | +1 |
| Fights that cost half the hall, in 100 | −0.1 (−0.2 to 0.0) | 0.0 | +1 |
| Dead under the open sky, a party | 0.00 | 0.00 | below +0.05 |

It passes all four. It acts in three halls out of the 786 fights: Craghearth; Thunderhome (17 ticks in, and nothing came of it); and the script's p2-6, where an inner door locks at 259 and not at 529 and as many die. So the average says only that it does no harm; it goes in on Craghearth and on its test.

**How common soldiers cost more than they save.** One dead or more on average than with the squads disbanded:

| | `d` | `h` |
|---|---|---|
| Fights | 786 | 764 |
| Dead a party, with squads and without | 1.3 and 8.4 | 1.2 and 7.3 |
| Soldiers save one or more | 196 | 161 |
| Soldiers cost one or more | 65 | 106 |
| … of these: soldiers below hold the gate (this fault) | 1 | 0 |
| … soldiers out in the open hold it | 21 | 43 |
| … soldiers die in the fight, the gate not held by them | 40 | 61 |
| … ten or more die either way, by chance more with them | 3 | 2 |

Two games each, so some of the 65 and 106 are chance. **Craghearth's cause is found nowhere else.** In the others it is the squads who die: 43 of the 52 more dead where soldiers outdoors hold the gate in `d`, 68 of 72 in `h`; in the 101 fights after them 190 of 236. Men who are disbanded sit behind the door and live. And where soldiers outdoors hold the gate, 158 and 252 fights in all, those who are not soldiers fare far better with them than without: −8.6 a party (−13.2 to −4.6) and −5.1 (−8.3 to −2.4).

So that is no fault of the door. A squad on Active that sees foes outside goes out to them, by the player's order (16), and 19 waits for every dwarf who is out, a soldier too. The game already says it where the order is given: "Under Hearth {squads} still chases foes outside: [i] holds it at its post." No rule and no word is changed for it.

**The sweep.** Run 52756220690: twelve halls, nine years, with the mend and on 67a18e944. Every hall comes out the same to its last world hash: 169 dead on both sides, the same raids, no rule newly broken (p4-1 has one finding on both sides). The two sides were checked to have played their own code. So the mend never acted in them. The sweep shows that it does no harm to halls built like the script's, and nothing about halls with several alert doors, which the script seldom builds.

## Progress

- [x] The cause, step by step.
- [x] The mend, with three tests; two of them fail without it.
- [x] The rule in 19 § Hearth alert retreat.
- [x] The 786 fights, Craghearth eight times each way, and the sweep.

## Not checked

- Halls with several alert doors, apart from Craghearth, Thunderhome and p2-6: there are no more among the saved fights where it acts.
- Whether soldiers should come up from their posts to a raider already in the hall. In Craghearth none did. That is what their order says, and with the gate shut in time it does not arise there.

After the sweep one line was changed that no fight can tell: a search that ran into its limit is not made again in the same tick.

**Gates.** CI run 52779103940 on fa1e66456, green; e2e: 70 passed. No golden and no world hash changed.
