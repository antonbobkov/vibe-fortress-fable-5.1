# T-1262 — A full tomb says nothing, and the dead wait for a month

**Closed:** 2026-12-16, in 04382f42e.

**Source:** play-test 19 (`reports/audits/2026-12-16-playtest-19.md`, finding 1) · **Size:** S · **Needs:** — · **Status:** open

## Why

At Silverstair (Year 4, 60 to 80 dwarves), Tomb #1 had 12 tiles and 6 coffins, every one taken. Ten dwarf bodies had lain unburied for 24 to 36 days. Every dwarf in the hall held "−4 The dead lie unburied." the whole time. Coffins were in stock (Stocks: 10 coffins).

Everything the player could read pointed the wrong way:

- The standing alert said "10 dead wait for burial and no coffin is free: build coffins [b > Furniture], best in a tomb [z]." But coffins were already built and in stock.
- The tomb's panel said "Coffins ready: 0 of 2" in red, with no reason (`reports/audits/2026-12-16-playtest-19/full-tomb-silent.webp`).
- Mood's Helps line said "a coffin [b > Furniture] in a tomb zone [z] for each body".
- No coffin order was made: `buildings.tombShortfalls()` was empty, because the tomb had no free tile to place one on.

Nothing said "Tomb #1 is full". The spec knows the case (14 § Burial, Coffins ready: "A body still waits when every tomb is full; another tomb is the player's to make."), but no line tells the player. I found it only by reading the tomb's tiles in the debug hook.

Once I drew Tomb #2, coffins went in the next day and three dead were buried within days. A third tomb (30 tiles) took the rest: the log said "A dwarf has been laid to rest. x7" on one day. The hall spirit went from 60 to 69 in three days as `unburied_dead` cleared.

## What to do

- When the dead wait and every tomb is full (no tomb can place a coffin: no free tile it may take), the unburied-dead alert says so and names the step: "10 dead wait for burial: Tomb #1 is full. Zone another tomb [z]." Pick a key such as `announce.unburied.tombs_full`. It is a standing alert like the others.
- A full tomb's panel says why its coffins ready stay short: "Coffins ready: 0 of 2 · full: every tile holds a coffin or keeps the way in" (in the alert colour).
- Mood's Helps line for `unburied_dead` can stay as it is.

## Spec

- `docs/02-systems/15-happiness-and-morale.md` § The unburied dead: add the full-tomb line and its key, before the "build coffins" lines (a full tomb is the first thing to fix).
- `docs/02-systems/14-buildings-and-rooms.md` § Burial, Coffins ready: the tomb panel's "full" words.
- `docs/04-implementation/ui-screens/panels.md` (Zones, tomb): the same.

## Tests

- Unit: one full tomb, coffins in stock, a body past `UNBURIED_DAYS`: the alert reads the full-tomb line, not "build coffins".
- Unit: a full tomb's panel shows the full words; a tomb with free tiles does not.

## Decision

- A tomb is full when 14's coffin placement (`TombKeeper.site`) finds no tile it may take; new reader `buildings.tombFull(zoneId)`.
- The alert checks, in order: a body out of reach with coffins for the rest (T-1269); short of free coffins with every tomb full: `announce.unburied.tomb_full` ("Tomb #1 is full. Zone another tomb [z].", one tomb) or `announce.unburied.tombs_full` ("every tomb is full", several); then the coffin lines as before.
- The tomb panel keeps "Coffins ready: 0 of 2" as it is and puts the reason on its own wrapped line under it, in the alert colour, up to three rows ("Full: every tile holds a coffin or keeps the way in. Zone another tomb [z]."), only while fewer are ready than it keeps. A line of its own reads better than a suffix the narrow count row would cut.
- 12's standing coffin order for a full tomb is left as it is (out of scope; the coffins it makes can still be placed outside a tomb by hand).
