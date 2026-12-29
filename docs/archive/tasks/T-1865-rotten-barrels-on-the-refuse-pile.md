# T-1865 — A refuse stockpile fills up with barrels that hold one rotten mushroom each

**Closed:** 2026-12-29.

**Source:** [faults in the week's code](../../../reports/audits/2026-12-29-faults-halls.md) · **Kind:** rule that surprises · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

When all that a barrel holds has rotted, the barrel is carried to the Refuse stockpile, rot and all (13 § Stockpiles, *A stockpile clears what does not belong on it*). In play-test 63's hall all nine tiles of the Refuse stockpile are taken by barrels: in Spring of Year 11 eight held one to five rotten mushrooms and one was empty. 111 days later six still held theirs, since rot goes at a quarter of its speed in a container on a stockpile. The empty ones stay too: no other stockpile has room. So no bone or rotten thing can be put there, and the hall is nine barrels short.

- Rot carried to a Refuse stockpile is tipped out on the tile, and the barrel is free again; or the rot alone is taken out of the barrel, and the barrel stays in the larder.
- Loose rot stinks indoors (miasma) where rot in a barrel does not, so a Refuse stockpile inside would begin to smell: to be said in 13, and perhaps kept to stockpiles under the sky.

**Check:** a unit test: a barrel with one rotten turnip and a one-tile Refuse stockpile; the rot ends on the tile, the barrel is empty and can be fetched.

## Progress

2026-12-29. Neither way above: tipping the rot out would make it stink indoors. The rule (13 § Stockpiles, § Rot):

- A container with nothing but rot in it is taken to no stockpile for refuse alone, and one that stands on such a stockpile is put aside. Looked at each day too, so that an old save's barrels go. On any other stockpile it stays.
- What has rotted goes at full speed in a barrel as on the ground (it went at a quarter). Fresh and stale goods keep as before.

**Measured**, thirty days from six saves, each played once without the rule and once with it (`test/perf/rot_barrels_probe.test.ts`; runs 52596435763, 52600693165, 52602791480, 52602802612). Five are play-test 63's hall in Years 10 to 12, one is play-test 62's. The end of the thirty days, or the mean of a day where it says so:

| | s12-au7 | s16-wi14 | s17-sp2 | s28-au24 | s32-sp2 | 62: s29-sp23 | Mean difference, 95% |
|---|---|---|---|---|---|---|---|
| Refuse tiles under barrels | 9 to 0 | 9 to 0 | 9 to 0 | 9 to 0 | 9 to 0 | 11 to 0 | -9.3 ± 0.9 |
| Rotten things in the hall | 786 to 179 | 446 to 207 | 461 to 280 | 846 to 681 | 1041 to 627 | 193 to 52 | -291 ± 192 |
| Barrels with rot beside goods | 40 to 9 | 31 to 12 | 33 to 25 | 58 to 45 | 80 to 45 | 9 to 4 | -18.5 ± 12.9 |
| Empty barrels | 53 to 97 | 85 to 89 | 90 to 91 | 201 to 216 | 253 to 263 | 6 to 12 | +13 ± 17 |
| Dwarves in the stink, mean | 0.2 to 0.5 | 0.2 to 0.3 | 0.2 to 0.8 | 3.4 to 5.8 | 2.3 to 4.8 | 1.6 to 0.6 | +0.8 ± 1.4 |
| Food | 1317 to 1298 | 1275 to 1265 | 762 to 1232 | 3645 to 3533 | 3029 to 2940 | 501 to 497 | +39 ± 226 |
| Hall spirit, mean | 62.7 to 64.9 | 66.6 to 67.0 | 61.8 to 62.6 | 65.4 to 64.4 | 64.6 to 61.3 | 62.6 to 62.8 | -0.1 ± 2.0 |

- The tiles are free within two days and stay so. In the two halls with a heap of loose rot under a roof they fill again with that rot, one stack a tile, which is what they are for.
- Once, while an old heap is carried out past the tables, 10 to 48 dwarves stand in the stink for one to three days; then it is as before.
- Food ends 0.3 to 3% lower in five of the six pairs. In s32 the 100 are mushrooms that lay on the farm floor from the start and rotted there; without the rule they were fetched on day 8. Clearing the pile brings this on, the speed of rot does not (runs 52601735037, 52601743267); why the fetch came later was not found. A small loss is not ruled out.
- A first, wider rule (every emptied barrel off every stockpile that asks for none) was measured too and dropped.

Tests: test/unit/items/t1865-rot-only-barrels.test.ts.
