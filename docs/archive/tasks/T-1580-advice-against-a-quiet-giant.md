# T-1580 — The hill giant's arrival gives the advice for a raid

**Closed:** 2026-12-24.

**Source:** [play-test 37](../../../reports/audits/2026-12-24-playtest-37.md), finding 5 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The warning and the Threats panel are clear: he takes what lies under the sky, and "it leaves in 3 days if nobody fights it". But the line of his arrival ends as a raid's does: "The alert is Calm: [m] [3] sends the civilians to shelter; Active [v] sends the squads." Active squads take no notice of a giant that nobody has struck. It takes a kill order, and that is the one thing that makes him fight.

## What to do

For a beast that lets everyone be, the arrival says what is so: "Bring in food, drink and animals; he goes by himself in 3 days. A squad fights him only on a kill order [m] [S-k]." The usual ending stays for a beast that attacks.

Beside it: the bill at the end cuts the list too soon. "It took a sheep, a goat, 40 dimcap ale and 1 more" hid 20 meals.

## How to reproduce

The visit was started by the debug hook. Load `out/t-playtest-37-saves/G1-come.deepholm`: he is on the map.

## Done when

The arrival line of a quiet beast has its own ending, and the four things of the bill are all named.

## Decision

Built. The ending goes by the beast's temper: a neutral one gets it (`announce.beast.lets_be`, or its own `announce.beast.<id>.lets_be`), one that goes for people keeps the raid's. `test/unit/ui/t1569-beast-lines.test.ts`.

- The ending stands under every alert, not only a Calm one: Active squads take no notice of him whatever the alert.
- The bill names up to five kinds before "n more".
