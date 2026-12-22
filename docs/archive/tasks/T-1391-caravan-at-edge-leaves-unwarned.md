# T-1391 — A caravan waiting at the edge for a depot leaves after three days with no warning and no deadline

**Closed:** 2026-12-22, in 5ac2b14a3.

**Source:** play-test 28 (`reports/audits/2026-12-22-playtest-28.md`, finding 3) · **Severity:** minor (a lost caravan and −2 standing for a first-year fort) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (`deep-327-1`), Summer 9, Year 1. The Hillfolk caravan arrived from the north and "waits at the edge for a trade depot". I had placed a depot north of the brook. It was blocked, because no dwarf could reach it, and T-1370's warning had said so. I built the bridge floor. On Summer 12 the caravan left: "The Hillfolk caravan has departed", standing −2. There was no warning before it.

- The waiting line does not say how long the caravan waits (`DEPOT_WAIT_DAYS`, 3).
- `CaravanLeaving` ("leaves tomorrow: [c] [t] to trade", T-1372) is raised only for a caravan at its stay's end (20 § A caravan about to leave untraded). A caravan waiting at the edge never gets it.
- A depot plan already on the map (placed, not yet built) does not hold the caravan.

On the cold site the same caravan waited at the edge on Summer 9 with no depot. I placed one at once; it was built in a day and the caravan came in. So the rule works when the player is quick. The trouble is that nothing says the clock is running.

## What to do

- The waiting line says the deadline: "The Hillfolk caravan waits at the edge for a trade depot: it leaves in 3 days."
- One day before a waiting caravan gives up, raise the same `CaravanLeaving` alert: "The Hillfolk caravan leaves tomorrow: build a trade depot it can reach."
- Maybe: a placed depot that is being built (its site work open) holds a waiting caravan for up to `DEPOT_WAIT_DAYS` more days. This is a simulation change and needs a sweep. Leave it out if the lines are enough.
- The civilizations panel's schedule line shows "waiting at the N edge, leaves in N days".

## Spec

- `docs/02-systems/20-trade-and-caravans.md` (§ Arrival step 2, `CaravanWaiting`; § A caravan about to leave untraded).
- `docs/02-systems/24-ui-and-input.md` (§ Announcements: the caravan lines).

## Tests

- An announcement test: a `CaravanWaiting` line names the days left; a waiting caravan one day from leaving raises `CaravanLeaving` once.
- If the hold is done: a system test where a depot under construction keeps a waiting caravan, plus a paired sweep.

## Decision

- **No hold for a depot being built.** The two lines (the deadline on the waiting line, and "leaves tomorrow" the day before) are enough: on the cold site a depot placed at once was built in a day, and the play-test's lost caravan was lost to an unwarned clock, not to a short one. The hold would be a simulation change and need a sweep; it is left out, and 20 § Movement step 2 now says a planned depot does not hold the caravan.
- **The warning is stateless.** `CaravanLeaving { reason: waiting }` is raised on the one `DayPassed` that falls in the last day of the wait (`DEPOT_WAIT_DAYS − CARAVAN_LEAVING_WARN_DAYS` days in), so nothing new is saved, the caravan's `leavingWarned` (its stay's flag) is untouched, and world hashes do not move. Its own string, `announce.caravan_leaving_waiting`, says "build a trade depot it can reach" for both reasons (no depot, or one it cannot reach).
- **`CaravanWaiting` carries `days`** (`DEPOT_WAIT_DAYS`), and `announce.caravan_waiting` says "it leaves in 3 days". The `unreachable` line is left as it is: it is already the longest caravan line, the depot panel wraps it into `DEPOT_WARNING_ROWS` rows and more words would cut it there; the leaving alert and the Civilizations panel give its deadline.
- **The Civilizations panel** puts the waiting line under the civilization's header, where the waiting trade request's line goes ("Waiting at the north edge for a trade depot: leaves in 3 days."), not in the schedule row, which has no room for it beside the reputation and season; the row keeps " here!". `trade.activeCaravan()` gives the wait's days left while the caravan waits, and its edge.

## Progress

- Done: trade (`warnWaiting`, `days`, reader), strings, Civilizations panel, spec 20 (§ Movement step 2, events, registrations, reader), `panels.md` § Civilizations, event catalog; test `test/unit/trade/t1391-caravan-waiting-deadline.test.ts`. Expectation changed: `test/unit/ui/t618-first-year.test.ts` (the waiting line now ends with the days).
- CI 51061987015 green (e2e: 64 passed). Local gates green after merging origin/master (Vitest 5): static checks, test/unit/ui, test/unit/render, test/golden (world hashes and render goldens unchanged, so no sweep). Screenshots: out/t-pt28-minor-shots/.
