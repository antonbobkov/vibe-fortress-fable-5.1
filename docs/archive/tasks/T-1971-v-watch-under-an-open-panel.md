# T-1971 — "[v] watch" does nothing of the kind while a panel is open

**Closed:** 2027-01-02.

**Source:** [play-test 78](../../../reports/audits/2027-01-02-playtest-78.md), fault 3 · **Kind:** interface · **Severity:** low to medium: one misses the feast · **Size:** S · **Needs:** nothing · **Status:** done

"Somebody beats a pan with a ladle. The hall is called to the feast. [v] watch, [Space] go on." I had Units open, where the feast's own page is. `[v]` answered: "Nobody is inspired. From Year 3 on, once a season, a dwarf of level 7 or more in a making skill may be." The view stayed where it was, over an empty row of bedrooms, and the feast went by unseen.

Save `32-wi13-y2`. Open Units, run to hour 17 of Winter 14, press `[v]`. With no panel open it goes to the hall, as it should.

Cause: the open panel takes the letter for itself (`src/ui/panels/units.ts:885`; Military has a `[v]` as well, Active). The same may hold for the other lines that offer `[v]`: the harvest evening, the embers, the tale of a raid. I tried only this one. A click on the key in the line was not tried either.

## To do

When the game stops itself and offers a key, that key works, whatever panel is open; or the line offers one that no panel takes.

## Done when

A unit test: with Units and with Military open, the key in the feast's line shows the hall.

## Done

A letter that a line offers does what it does on the main screen, whatever panel is open, for as long as the line would hold the strip: until the next key or click. It counts for the lines the game stops for, alert lines too. A panel's letter (`[m]`, `[u]`, `[t]` …) opens that panel over the open one. Of `[m] [1]` only the first is offered so; the second is Military's own. A text field, and a list that takes letters, keep them. (`src/ui/offered-keys.ts`; 24 § Player-facing behavior.)

Looked through: every line of the log with a key in it, about 150. Those the game can stop for: the feast, the harvest evening and the embers (`[v]`), a raid's tale (`[v]`), a captain's call and the raiders' offer (`[t]`), a beast to keep out of (`[h]`), the one the dead awaited (`[x]`), cut off (`[u]`), shut outside, bleeding to death and "Foes came too near" (`[m]`), a squad that gives ground (`[i]`, now "[m] [i]": alone it is no key of the main screen), the calm after a raid (`[m]`), orders `[o]`, sorties `[r]`, zones `[z]`, jobs `[j]`.

Left: a line that does not stop the game (its stop is turned off in the settings) offers its letter as before, which an open panel may take; a click on the key in the line works there. Test: `test/unit/ui/t1971-offered-key.test.ts`.
