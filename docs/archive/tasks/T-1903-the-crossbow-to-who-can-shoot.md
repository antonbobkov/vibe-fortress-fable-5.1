# T-1903 — One crossbow in the squad goes to whoever comes first, not to who can shoot

**Closed:** 2026-12-31.

**Source:** [play-test 70](../../../reports/audits/2026-12-31-playtest-70.md), cost 1 · **Kind:** rule · **Severity:** medium · **Size:** S · **Needs:** a paired sweep · **Status:** done

The Warband preset brings Torunn (Crossbow 5), Snorri (Axe 5), Palnir (Axe), two axes and one crossbow. Put in one squad with "ranged" on, Snorri took the crossbow and all 25 bolts, and Torunn an axe. The Military page then warned that Snorri is a green archer.

Each member looks for gear in turn (`combat/equipment.ts`), and the first takes the only launcher.

**Proposal.** In a ranged squad with fewer launchers than members, those with the highest skill in the launcher's class look first; ties by id as now. The rest take what the squad asks for otherwise.

The other half of that day is mended on the branch of play-test 70: Snorri's squad was set to blades, he gave the crossbow back, and kept the bolts for two weeks. They now go back with the crossbow.

**Check:** a squad of three from the Warband preset, ranged on: the crossbow and the bolts are with the dwarf who has the crossbow skill, whatever the order of the members.

## Decided and done (2026-12-31)

The orchestrator decided: as proposed. The rule is 16 § Equipment, *Who shoots* (`kitOrder` in `combat/equipment.ts`).

- In a squad that shoots with fewer launchers than members the best shots look first. Those alike keep the squad's order, which is what "as now" was.
- A better shot who joins later is given the crossbow with its bolts, unless one of the two is in a fight.
- Whoever gets none takes the best real blade there is, after the soldiers of the other squads (mended before the merge, see below). Before, he went unarmed. An axe or a pick kept for the workers stays in store.

**Measured** (`test/perf/t1903_who_shoots_arena.test.ts`: the Warband's three fighters, one crossbow, 25 bolts, two axes, the members in each of the six orders; 400 fights a row, run 52979751335 with the old rule, 52979748161 with the new; dwarves dead of 3, with 95% intervals):

| Against | Before | After | Difference |
|---|---|---|---|
| an ambush of 3 at peril 1 | 2.60 | 1.84 | -0.77 ± 0.08 |
| an ambush of 4 at peril 1 | 2.75 | 2.11 | -0.64 ± 0.08 |
| 1 cave crawler | 0.67 | 0.46 | -0.20 ± 0.06 |
| 2 cave crawlers | 1.20 | 0.88 | -0.32 ± 0.06 |

The crossbow was with the marksman in a third of the fights before, in all after; two of three were armed before, all three after. Where the marksman had it before too, the blade for the third alone is worth -0.42 ± 0.13 against the ambush of 3.

**The paired sweep** (T-1902 and T-1903 together, run 52996081075, the twelve long halls of nine years, base `a5cb10735` and this branch in the same jobs): six halls played to the last hash the same, six parted. Dead a hall 15.1 before and 17.0 after, +1.92 (-2.92 to 8.58): nothing is shown, and harm is not ruled out. The rise is one hall, p4-1 (15 to 49 dead, spread over the raids of eight years); the other eleven went from 15.1 to 14.1. No hall was lost. Dwarves at the end 79.3 and 79.3, wealth in Year 9 339 and 321 thousand (-49.6 to +8.0), tick the same. One broken rule after and two before, all of the known kind (`dwarf.frozen-2d`, Work of inspiration).

The script gives its strong halls a squad with crossbows, so the sweep does meet this rule; it was not measured which of the two rules parted a hall.

## Before the merge: is p4-1 chance? (2026-12-31)

Hall p4-1 went from 15 dead to 49 in the sweep. Either its raids took another path by chance, or there is a mechanism that the arenas did not cover. **Written down before the runs were started:**

- **Arms:** the base `a5cb10735`; T-1903 alone (this branch with `gathersFirst` answering no); both rules.
- **Halls:** p4-4 to p4-11 (peril 4) and p3-3 to p3-6 (peril 3), none of them in the sweep, four years each; and p4-1 again for nine years.
- **Compared:** the dead a hall of the twelve, each arm against the base and both rules against T-1903 alone, by hall, with the middle 95 of 100 of 10,000 draws of whole halls: **(a)** to those who came against the hall (ambush, raid, siege, bandits, thieves), soldiers and others apart; **(b)** to the monsters of the caverns; and all together. p4-1 is not counted with them, since it was picked because it went badly.
- **Guess 1:** those of the crossbow squad with no crossbow, who had nothing in hand, now have a blade and go into the melee. Then the crossbow squad's blows with a blade and its dead with a blade in hand go up in the arms with T-1903.
- **Guess 2:** a squad is gathering against a beast of the caverns when raiders come. Then there are gatherings with a party on the map, and dead whose squad gathers.
- **Guess 3:** the blades that squad takes are missing in the others' hands. Then more of the other squads' soldiers fight with nothing or a worse weapon.
- **What decides:** if one of the three is seen in the additional dead, it is a mechanism and is mended, whatever the interval says. If none is, and the interval of (a) holds zero, it is called chance, with these numbers.

### What the first run showed (run 53014729742, 39 games, all whole)

Dead a hall over the twelve new halls, four years, with the middle 95 of 100:

| | Base | T-1903 alone | Both | T-1903 against the base |
|---|---|---|---|---|
| (a) by those who came against the hall | 15.58 | 14.58 | 14.58 | -1.00 (-3.42 to +0.50) |
| ... soldiers | 7.33 | 6.58 | 6.58 | -0.75 (-2.00 to +0.17) |
| ... others | 8.25 | 8.00 | 8.00 | -0.25 (-2.08 to +1.08) |
| (b) by the monsters of the caverns | 0 | 0 | 0 | 0 |
| all | 16.83 | 15.92 | 15.92 | -0.92 (-3.58 to +0.75) |

- **T-1902 never acts in these halls.** The script sends nobody against a monster of the caverns: no squad gathered in any of the 13 halls, and the arm with both rules is the arm with T-1903 alone to the last dwarf. So guess 2 is out, p4-1 parts by T-1903 alone (day 125), and **no sweep of this script says anything about T-1902**; its arena is all there is.
- **Guess 1 is not it.** Of the 34 additional dead in p4-1 two were shooters with a blade in hand (days 640 and 745). 17 were dwarves in no squad with nothing in hand, most of them in flight from an ambush in the open. In all 13 halls shooters with a blade died 6 times, and shooters with nothing in hand twice on the base.
- **Guess 3 is a flaw, and is mended.** p3-6, day 392: the shooter without a crossbow took a dagger, and a soldier of the Shields who had it on the base stood there with nothing. p4-10: he took the wooden swords the Shields drill with. The arena had one squad and could not show it. Now a shooter takes only a real blade, only while more lie free than the soldiers of the other squads lack, and gives it up to one of them who has none. It is not what happened in p4-1: there every soldier of the Gate Guard had a blade in both arms as they parted.

### What is run next, written down before

1. The twelve halls again with the mended rule, alone and with T-1902, against the same base games (a game plays the same to the last hash every time).
2. **Is p4-1 chance?** p4-1 for nine years, eight times on the base and eight times on the mended code, each time with 1 to 8 rolls of the dice thrown away on day 125, where the arms parted. Nothing else differs between the eight. If the base alone comes to such numbers as 15 and 49, the difference is chance; and the means of the two eights show whether the rule costs lives in this hall.

### The answer (run 53028131217, 41 games, all whole)

**p4-1 is chance.** Nine years, eight games on the base and eight with the mended rule, between which only 1 to 8 rolls on day 125 differ:

| p4-1, dead | Base, 8 games | Mended rule, 8 games | Difference (95 of 100) |
|---|---|---|---|
| all | 34.5 (22 to 46, standard deviation 8.5) | 29.0 (17 to 44) | -5.5 (-13.4 to +2.6) |
| by those who came against the hall | 30.9 (20 to 41) | 27.5 (17 to 40) | -3.4 (-10.2 to +3.9) |
| ... soldiers | 14.1 | 13.9 | -0.2 (-5.0 to +4.2) |
| ... others | 16.8 | 13.6 | -3.1 (-7.0 to +0.5) |

The base's 15 in the sweep was the luckiest of its nine games, and the 49 lies three above its unluckiest. The hall loses about 34 whichever rule it plays by.

**The twelve halls with the mended rule**, four years: dead a hall 16.83 on the base and 17.42, +0.58 (0.00 to +1.25); by those who came against the hall 15.58 and 16.25, +0.67 (0.00 to +1.42), soldiers +0.75 (0.00 to +1.83), others -0.08 (-0.67 to +0.33); by the caverns none. With T-1902 the same to the last dwarf. Seven halls played the same as the base and two more lost as many. Three lost more: p3-4 28 for 26, p3-6 10 for 7, p4-4 18 for 16. The interval touches zero, so who died was looked at, as written down before: of the additional dead none is a shooter with a blade, and none a soldier who lacked one. They are guards with sword, spear or mace in hand and dwarves in flight, in raids of other days. A harm of up to one dwarf a hall in four years is not ruled out by these twelve; the eight games of p4-1 point the other way.

The sweep of nine years above was played with the rule before the mend and was not repeated: one hall moves by 8.5 (standard deviation) when a few rolls change, so twelve halls cannot show an effect of this size.
