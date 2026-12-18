# T-1377 — "146 goods wait: no stockpile" for a whole year, beside a stockpile that takes nothing

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 8) · **Severity:** minor · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (seed `deep-327-1`). In Spring, Year 1, I drew Stockpile #1 (22 tiles) on the surface by the wagon and went on to the hall, the farm and the pastures. A new stockpile takes nothing until a preset is chosen (13 § Stockpiles). The zone's panel says so in the alert colour: "Takes nothing: choose a Preset." But that panel only shows once the zone is opened, and I didn't open it again.

For the rest of the year:

- The Stocks panel read "161 goods wait: 146 no stockpile". "No stockpile" read as "you have no stockpile". I had one.
- The zones list read "Stockpile #1 (Nothing)". That is easy to take for a name.
- The hunter's spent bolts, the wagon's goods and the butchered meat lay loose all year. Food rotted in the open (173 to 33 between Summer 21 and Autumn 7), and the bolts were never brought back (see T-NEW `ammo-count-includes-lost-bolts`).

The tutorial line and the help both say "a new stockpile takes nothing". It is easy to forget once the zone is drawn.

## What to do

- When goods wait for "no stockpile" and a stockpile takes nothing, say so in the reason: "146 goods wait: no stockpile takes them; Stockpile #1 takes nothing: choose its Preset [z]."
- Maybe: an alert once, a day after a stockpile is drawn and still takes nothing ("Stockpile #1 takes nothing: [z] then its Preset.").
- Or open the preset picker right after the stockpile is drawn, so the player chooses in the same step.

## Spec

- `docs/02-systems/13-items-and-storage.md` (§ Stockpiles: a new stockpile accepts nothing).
- `docs/04-implementation/ui-screens/panels.md` (§ Zones, stockpile preset; § Stocks, the goods-wait line `ui.goods_wait.line`).

## Tests

- A UI test: goods waiting while a stockpile takes nothing name that stockpile in the goods-wait line.
