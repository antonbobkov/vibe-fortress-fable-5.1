# T-1581 — Five soldiers in plain iron kill the hill giant without a loss

**Closed:** 2026-12-24.

**Source:** [play-test 37](../../../reports/audits/2026-12-24-playtest-37.md), finding 6 · **Severity:** medium · **Size:** S · **Needs:** nothing; T-1574 measures the visits · **Status:** open

## What was seen

One fight, begun by a kill order: five soldiers, skill 9 and 10, in the plain iron they embarked with. "Otta Pinefist has struck the hill giant. It is coming for the gate." He never came to the gate. He landed two blows, for 18 and 12, and turned to leave with 93% of his blood left. He then fainted from pain in the pasture and was cut down where he lay, ten hours after the first blow. One soldier was wounded, and none died.

A raid of sixteen goblins had killed three of the same soldiers in four hours. If this one fight is typical, the visit is an easy kill for a hall with a trained squad, and it is better to fight him than to let him be.

**Decided 2026-12-24 (orchestrator):** A and B. A great beast does not faint from pain, and the giant leaves after real loss of blood; T-1571 found that armor and the flee threshold are what make a beast tough, so set those by its arena. A trained squad in iron should win at a price; an untrained one should not.

## What to do

First measure it with weaker squads (T-1574). Then one of:

- **A. He bears pain.** Great beasts do not faint from pain, only from loss of blood.
- **B. He stands his ground longer,** and turns to leave at a third of his blood lost, not at the first wounds.
- **C. Leave it.** It is one giant; a trained squad should win.

My pick is A and B together: the line promises that he comes for the gate, and he should.

## How to reproduce

Load `out/t-playtest-37-saves/G2-sitting.deepholm` and give both squads a kill order on him.

## Done when

The owner or the orchestrator has picked, and the arena of T-1574 shows the cost.

## Decision

A and B are built. No pain makes a great beast faint ([17](../../02-systems/17-health-and-medicine.md) § Bleeding, pain, consciousness), and it turns for home by its blood alone ([18](../../02-systems/18-threats-monsters-and-raids.md) § Great beasts, `driven_off`). `test/unit/threats/t1581-beasts-bear-pain.test.ts` asks both of every great beast that has a `flee`.

Measured in GitHub run 51689860073 (the drake in 51694974497), 24 visits a case; the whole table is in 18 § Great beasts. Dwarves dead a visit, before and after:

| Squad | Hill giant | Hoard drake | Iron boar |
|---|---|---|---|
| five in iron, level 2 | none, now 2.8 | 1.8, now 2.8 | 1.1, now 1.3 |
| five in iron, level 8, two marksdwarves | under 0.1, now 1.2 | 0.7, now 1.0 | 0.5, now 0.5 |
| five in steel, level 10 | none, now 0.4 | 0.4, now 1.1 | 0.3, now 0.3 |

- **The giant** has armor 19 and flee 60, from 6 and 50. A trained squad in iron always sends him off or kills him, for a dwarf or so; an untrained one loses nearly three and fails in 5 of 24.
- **He leaves at two fifths of his blood lost, not a third.** At a third (flee 67) an untrained squad did better, 2.3 dead.
- **Armor 19 is near an edge.** At 22 iron no longer bites him; in a short local trial he then killed every squad in iron.
- **The drake** has armor 15 and flee 62, from 18 and 20; **the boar** armor 8 and flee 82, from 13 and 12. Below 40 percent of its blood a creature faints, so a `flee` of 40 or less would never turn one.
- **The boar is now nearly always driven off, not slain,** since what turns it is a small loss of blood: it was slain in 12 of 144 fights.
- **The drake was first given flee 88,** and was slain in 1 of 144 fights, so its remains could hardly be won. Of 28 pairs of armor and flee tried after that, 15 and 62 came nearest: the steel squad with marksdwarves and a runecaster slays it in 9 of 24, five in steel in 6.
- **What it costs the weak:** copper loses 2.6, from 3.6, and three in iron 2.8, from 3.0. Three in iron turn it in 8 of 24 and kill it in 3; where they turned it more often, steel slew it less.
- **The drake's armor is near an edge too.** At 16 copper hardly bites it: that squad then loses 7 and the drake stays.
