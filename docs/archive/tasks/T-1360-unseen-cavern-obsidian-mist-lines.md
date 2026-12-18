# T-1360 — "Obsidian has formed" ×407 and "A waterfall's mist fills the hall" ×20, from a cavern nobody has seen

**Closed:** 2026-12-18, in fc6b4a65c.

**Source:** play-test 26 (`reports/audits/2026-12-18-playtest-26.md`, finding 5) · **Size:** S · **Needs:** — · **Status:** done

## Why

Two of my fortresses dug into cavern one for water (seed `deep-8980-1`). The breach set water moving in the caverns below, and the log filled with lines about places the player has never seen:

- **Desert** (Crackmoor), Summer 2, Year 1, the day after the breach: "A waterfall's mist fills the hall." ×20 and "Obsidian has formed." ×165. Cavern two, still sealed and undiscovered, had its lake redistribute: water at z10 went from 552 tiles to 1,195 and at z12 from 534 to 285, beside about 18 tiles of magma.
- **Wetland** (Mirereach), Summer 22: "Obsidian has formed." ×407 and the mist line ×4. Cavern two (z10–12) has 543 water and 45 magma tiles at z10, none of it discovered (no tile of z4–15 has `discovered`).

04 asks for `ObsidianFormed` as a note per tile and `MistProduced` once per new mist area. Each line is correct, but together they are noise. The player reads them as news of their own fortress: the mist line says "the hall" and no hall was near; nothing says where the obsidian is, and a click goes nowhere.

## What to do

- Announce neither for a tile that isn't `discovered`. The obsidian is found when the cavern is.
- For discovered tiles, fold a day's obsidian into one line with a count and a place ("Obsidian has formed: 12 tiles near (40,45,z17).") that centres on a click, as other place lines do.
- Name the mist line by what it is in: "fills the hall" only in a room or zone, else "fills the cavern".

## Spec

- `docs/02-systems/04-fluids.md` § Water meets magma, § Mist, § Announcements.
- `docs/02-systems/24-ui-and-input.md` § Announcements and the log (folding).

## Tests

- A unit test: water meeting magma on undiscovered tiles emits no log line; on discovered tiles, one line a day with the count.
- A unit test: the mist line in an undiscovered cavern says nothing; in a discovered cavern with no room it says "the cavern".

## Progress

- Done. `ObsidianFormed` on an undiscovered tile has no line; a day's others are one line with the count and the first tile ("Obsidian has formed: 12 tiles near (40,45,z17)."), which a click centres on. `MistProduced` with no discovered tile has no line; it "fills the hall" when a discovered tile is in a zone, else "fills the cavern".
- Test: `test/unit/ui/t1360-unseen-fluid-lines.test.ts`.
