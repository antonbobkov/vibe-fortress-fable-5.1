# T-1581 — Five soldiers in plain iron kill the hill giant without a loss

**Source:** [play-test 37](../../reports/audits/2026-12-24-playtest-37.md), finding 6 · **Severity:** medium · **Size:** S · **Needs:** nothing; T-1574 measures the visits · **Status:** open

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
