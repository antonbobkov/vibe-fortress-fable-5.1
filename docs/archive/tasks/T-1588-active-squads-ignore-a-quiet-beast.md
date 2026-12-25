# T-1588 — "Active sends the squads" is still said of the dawn troll and the rime wyrm

**Closed:** 2026-12-24.

**Source:** [play-test 38](../../../reports/audits/2026-12-24-playtest-38.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

"A dawn troll has come … The alert is Calm: [m] [3] sends the civilians to shelter; Active [v] sends the squads." The wyrm's arrival says the same. T-1580 took this advice away from the beasts that have a `lets_be` line. It is as wrong for the others: with both squads Active, the doors open and the troll 15 tiles off, nobody went to it in seven hours. Only a kill order [m] [S-k] sends them. By the strings the hoard drake and the iron boar have it too; I did not test those two.

Look on the troll adds to it: "lets everyone be while nobody strikes it", while Threats says that it goes for whoever is out there with it.

## What to do

- Every great beast's arrival says that a squad goes only on a kill order.
- Look's state line for the troll and the wyrm says that they go for whoever comes near.

## How to reproduce

`out/t-playtest-38-saves/N4-night2.deepholm`: Calm, both squads Active, a night.

## Done when

No beast's arrival line gives advice that does nothing.

## Decision

Built. `test/unit/ui/t1569-beast-lines.test.ts`, `test/unit/ui/t1570-threats-beasts.test.ts`.

- A beast that goes for people says so as it arrives: "It goes for whoever comes near it, and leaves by itself in 4 days. A squad seeks it out only on a kill order [m] [S-k]." Under Calm the shelter half of the raid's ending follows, since that is worth doing; "Active [v] sends the squads" is said of no beast.
- Look: "goes for whoever comes near it" for those, "is after Ketil Ironvein, and lets the rest be while nobody strikes it" for the hound.
