# T-1816 — Webs in the hall, and nobody speaks of them

**Closed:** 2026-12-27.

**Source:** [the unmeasured](../../../reports/audits/2026-12-27-the-unmeasured.md), surprise 3 · **Kind:** ui · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A web holds whoever steps on it, each time, until a Gather zone takes it. In one saved hall of 69 half the hall stood in webs for a month. Spiders no longer spin away from their lairs, but the webs of older saves stay, and a way past a lair can still be webbed. The player sees slow dwarves and is told nothing.

## Ideas

1. A web on a way the hall walks is gathered as a chore, without a zone, by whoever hauls or weaves: it is silk, and wanted.
2. A line when several are held in a day: where, and what takes the webs away.
3. The walkers of the hall weigh a web as costly ground, so that they go round where they can.

## Done when

In the saved hall with the webs from day 591 of the report nobody is held a week after it is loaded and played on, with no order given.

## What was built

- All three ideas (18 § Cavern monsters, *Webs in the hall*; 22 § Costs, `WEB_STEP_COST`). In a cavern a web is a chore only once it has held a dwarf, for a lair is not the hall. None within `THREAT_RADIUS` of a living spider or her lair, none round a built cage: that is the ranch's, and a fence besides.
- A web on a stair could not be gathered: the job ended and the web stayed. Spiders web floors only, so it took a stair cut through a webbed floor.
- The very save of the report was not kept, and the run that made it did not repeat: the spider did not come up again. So twenty webs were hung on the busiest floors of two saved halls, the state the report describes. Before: 11 to 17 of 23 and 18 to 21 of 31 dwarves held at any time, for the eight days I looked. Now: all webs gone within a day, nobody held after it.
- Gates: CI 52116868508, with T-1814 (its file names the two scenarios mended after it).
