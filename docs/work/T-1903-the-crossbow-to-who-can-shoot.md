# T-1903 — One crossbow in the squad goes to whoever comes first, not to who can shoot

**Source:** [play-test 70](../../reports/audits/2026-12-31-playtest-70.md), cost 1 · **Kind:** rule · **Severity:** medium · **Size:** S · **Needs:** a paired sweep · **Status:** done

The Warband preset brings Torunn (Crossbow 5), Snorri (Axe 5), Palnir (Axe), two axes and one crossbow. Put in one squad with "ranged" on, Snorri took the crossbow and all 25 bolts, and Torunn an axe. The Military page then warned that Snorri is a green archer.

Each member looks for gear in turn (`combat/equipment.ts`), and the first takes the only launcher.

**Proposal.** In a ranged squad with fewer launchers than members, those with the highest skill in the launcher's class look first; ties by id as now. The rest take what the squad asks for otherwise.

The other half of that day is mended on the branch of play-test 70: Snorri's squad was set to blades, he gave the crossbow back, and kept the bolts for two weeks. They now go back with the crossbow.

**Check:** a squad of three from the Warband preset, ranged on: the crossbow and the bolts are with the dwarf who has the crossbow skill, whatever the order of the members.

## Decided and done (2026-12-31)

The orchestrator decided: as proposed. The rule is 16 § Equipment, *Who shoots* (`kitOrder` in `combat/equipment.ts`).

- In a squad that shoots with fewer launchers than members the best shots look first. Those alike keep the squad's order, which is what "as now" was.
- A better shot who joins later is given the crossbow with its bolts, unless one of the two is in a fight.
- Whoever gets none takes the best blade there is. Before, he went unarmed. An axe or a pick kept for the workers stays in store.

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
