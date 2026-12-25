# T-1587 — "Bring the animals in under a roof" cannot be done the plain way

**Closed:** 2026-12-24.

**Source:** [play-test 38](../../../reports/audits/2026-12-24-playtest-38.md), finding 3 · **Severity:** medium · **Size:** S to M · **Needs:** nothing · **Status:** done

## What was seen

A roc (staged) in Wolfgate, with five goats and four sheep. Its arrival line gives one piece of advice: "Bring the animals in under a roof". I made a pasture indoors and assigned them. There is no grass there: within the hour "The goats broke out of Pasture #3 to find grass", and they walked out under the roc. It took its four and left.

What does work is the Watch alert, [m] [2], with the animals taken off their pasture: all nine stayed in for six days and the roc left with nothing. A herd comes in under an alert or at a seen enemy, and a beast that lets everyone be does not count as one. The game says this nowhere.

## What to do

My pick is A and C.

- **A.** While a roc is warned of within a day, or is here, tame grazers without a pasture outdoors come in by themselves, as under Watch.
- **B.** An indoor pasture holds its animals while a roc is here. They grow hungry, which is the price.
- **C.** The advice names the way: "[m] [2] brings the herd in".

## How to reproduce

Load `out/t-playtest-38-saves/R4-indoors.deepholm` and run a day. For what works: from the same save take the animals off pasture, press [m] [2], run six days.

## Done when

A player who does what the line says keeps the herd.

## Decision

Built: B, so the advice is true as it stands. `test/unit/threats/t1572-roc.test.ts`.

- While a beast that takes animals is on the map or due within a day, a herd whose pasture lies wholly under a roof stays in it, hungry; one that has starved for five days goes out all the same (08 § Pastures and feeding, *Kept in*).
- Animals without a pasture were never its prey, so A needs nothing. C is not needed.
- `R4-indoors` run for six days: all nine live, and "The roc has gone. It took nothing."
- The starving line names no pasture outdoors to move them to meanwhile.
