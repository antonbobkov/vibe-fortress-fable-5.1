# T-1445 — The miasma note says "the hall grows more than it eats" before any farm has borne

**Closed:** 2026-12-22, in 79e8021d4.

**Source:** play-test 29 (`reports/audits/2026-12-22-playtest-29.md`, finding 5) · **Severity:** minor (the same wrong advice T-1389 took out of the rot note) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1389 made the surplus rot note drop "farm less" in a fortress whose farms have never harvested (`announce.rot_surplus_unfarmed`). On the default start (`deep-327-1`) that worked: on Spring 19 and Summer 2, Year 1, the note read "…: cook it, or keep it in barrels on a Food stockpile."

The miasma note beside it did not change. On Spring 21 and Summer 4, Year 1, before the first turnips were in (the first harvest came about Summer 6), the log said:

> Rotten food spreads miasma: 3 rotten bramble berry in Stockpile #1 (Food). The hall grows more than it eats; a refuse stockpile outdoors, or a dump, takes the rot away.

The same on the other two sites: Greenhollow (savanna) on Spring 22, Year 1 ("1 rotten nut in Stockpile #1 (Food). The hall grows more than it eats; …"), and Craggycrag (alpine, no soil and no farm at all until a cave plot) on Spring 28, Year 1 ("20 rotten turnip in Stockpile #1 (Food). The hall grows more than it eats; …"). The Craggycrag fort was starving two weeks later.

The hall had not grown anything. The food was the party's provisions and the gatherers' berries. `announceMiasma` (`src/ui/announcements.ts`) uses `announce.miasma_surplus` whenever `foodSurplus(readers)` holds and does not read `ui.cropHarvested`.

## What to do

- Before the first harvest, drop the "grows more than it eats" clause: "Rotten food spreads miasma: 3 rotten bramble berry in Stockpile #1 (Food). A refuse stockpile outdoors, or a dump, takes the rot away." The same for `announce.miasma_surplus_full`.
- Or say what is true then: "The stores hold more than the hall eats before it spoils".

## Spec

- `docs/02-systems/24-ui-and-input.md` (§ Announcements and the log: the miasma note).
- `docs/02-systems/13-items-and-storage.md` (§ Rot, miasma).

## Tests

- A UI test: in a fortress with `cropHarvested` false and a food surplus, the miasma note has no "grows more than it eats".

## Decision

(Agent, owner away, 2026-12-22.) The first option: before a farm of the fortress has borne (`UiState.cropHarvested`, the flag T-1389's rot note reads), the miasma surplus note drops the clause and gives the cure alone: `announce.miasma_surplus_unfarmed` "Rotten food spreads miasma: {what} in {place}. A refuse stockpile outdoors, or a dump, takes the rot away." and `announce.miasma_surplus_full_unfarmed` "…: refuse is full. A larger refuse stockpile, or a dump, takes the rot away." Both are one note with the surplus note (its key in the log stays `announce.miasma_surplus`), so the once-a-day rule holds across them. The second option ("the stores hold more than the hall eats before it spoils") was longer and says what the rot note beside it already says. The `AnnouncementLog` reads the flag from the UI state it is given (the fortress screen's); a log made without one keeps the old wording, as `rotAlert`'s default does.

Spec: 24 § Announcements and the log (Miasma). Test: `test/unit/ui/t1445-miasma-before-harvest.test.ts`.

## Progress

Done on branch t-ui-minor (2026-12-22): code, spec, strings and test. Local gates green (lint, typecheck, content, strings, interface, docs; vitest test/unit/render, test/unit/ui, test/golden: 3414 passed). No CI of its own (light-testing week; the merge gate runs CI).
