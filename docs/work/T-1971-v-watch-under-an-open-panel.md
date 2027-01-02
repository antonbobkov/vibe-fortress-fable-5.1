# T-1971 — "[v] watch" does nothing of the kind while a panel is open

**Source:** [play-test 78](../../reports/audits/2027-01-02-playtest-78.md), fault 3 · **Kind:** interface · **Severity:** low to medium: one misses the feast · **Size:** S · **Needs:** nothing · **Status:** open

"Somebody beats a pan with a ladle. The hall is called to the feast. [v] watch, [Space] go on." I had Units open, where the feast's own page is. `[v]` answered: "Nobody is inspired. From Year 3 on, once a season, a dwarf of level 7 or more in a making skill may be." The view stayed where it was, over an empty row of bedrooms, and the feast went by unseen.

Save `32-wi13-y2`. Open Units, run to hour 17 of Winter 14, press `[v]`. With no panel open it goes to the hall, as it should.

Cause: the open panel takes the letter for itself (`src/ui/panels/units.ts:885`; Military has a `[v]` as well, Active). The same may hold for the other lines that offer `[v]`: the harvest evening, the embers, the tale of a raid. I tried only this one. A click on the key in the line was not tried either.

## To do

When the game stops itself and offers a key, that key works, whatever panel is open; or the line offers one that no panel takes.

## Done when

A unit test: with Units and with Military open, the key in the feast's line shows the hall.
