# T-1696 — "Active sends the squads", and they stay in the barracks

**Closed:** 2026-12-25.

**Source:** [play-test 48](../../../reports/audits/2026-12-25-playtest-48.md), finding 2 · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Autumn 10, Year 1. Two goblin archers and two warriors fell on Runa Marblecloak, the Thane, some ten tiles from the gate. She was a soldier and fought alone for three to four hours until she died.

Six other soldiers, armed, were three levels below her the whole time. I played the hour three times:

| Order | What came of it |
|---|---|
| Hearth, as the banner's first key says | nobody came out; she died after three hours |
| Hearth, from a save of the evening before | all six "On duty" indoors; the ambush sprang nearer the gate, and she fled inside and lived |
| Both squads Active, as the banner's second key says | her own squad: "1 fighting · 1 on a break · 1 fled", then "1 going to bed"; she died after three hours |

The banner had said "Active [v] sends the squads", and the Military panel "still chase foes outside". Both are true only of foes that a soldier sees.

## Cause

On `pursue` a soldier takes a foe in his perception, and from the barracks he sees none (16 § Squads). *To the rescue* (T-1660) is for squads on `hold`, and only for one who is no soldier on duty. A kill order should reach anywhere; I did not get one given in my replay, so that is not checked.

## How to reproduce

`b7-ambush-au10` in `out/t-playtest-48-saves/`, then `[m]` `[v]` for both squads.

## What to do (own pick)

- An Active squad on `pursue` that has no foe in sight sets out for a comrade who is being fought within about 30 tiles' walk, or for the nearest raider known to the map.
- If that is not wanted, the words change. The banner: "Active [v] sends those who see them; [S-k] names a foe for all." The panel: "None of them sees a foe: [S-k] sends them."

## Done when

In the save, with both squads Active, at least two reach Runa within the hour; or the banner and the panel say what will happen.
