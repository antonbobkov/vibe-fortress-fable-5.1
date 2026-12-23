# T-1478 — [x] on a Build job in Jobs does nothing: the job is made again at once, and the panel says nothing

**Closed:** 2026-12-23, in b48ed3b66.

**Source:** play-test 32 (`reports/audits/2026-12-23-playtest-32.md`, finding 3) · **Severity:** minor — the player thinks a plan is gone, and it stays on the map and in the list · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Brightstair (`deep-7311-2` (20,53), Ashvale), glyph mode, Autumn of Year 1. A wall I had planned over open air (56,51,z28) sat in Jobs as "Build wall · no path". I selected the row and pressed `[x]`. The row stayed: the job had a new id (628, then 675) and the same reason. Only the wall's own building panel, `[x] cancel the plan`, took it away. I had "cancelled" the same wall from Jobs in Summer, and the saves made after it still held the plan.

The code is doing what it was written to: `CancelJob` cancels the job, and 14's producer hears `JobCancelled` and, since the building is still `planned`, makes its job again ("A cancelled job whose building still stands is made again", `src/systems/buildings/build.ts`). 11 says cancelling a terrain job clears its designation (`11-jobs-and-labor.md`, Cancellation); for a building's job it says nothing, and Jobs gives no word that its `[x]` did nothing.

## What to do

Pick one:

1. `[x]` on a `build` job (and a batch of them) in Jobs cancels the plan, as 11 does for a designation: the panel sends `CancelBuilding` for a planned or constructing building, which removes the plan and its job. This is what the key looks like it does.
2. Keep `CancelJob` as it is, and have Jobs say so: "A building's job comes back while its plan stands: cancel the plan in its panel (Enter)." and leave the row.

The first matches the designation rule and what the player expects; it needs a line in 11 (Cancellation) and in `panels.md` § Jobs.

## Spec

- `docs/02-systems/11-jobs-and-labor.md` (Cancellation: the terrain job rule; add the building job's).
- `docs/04-implementation/ui-screens/panels.md` (§ Jobs, `[x]`).
- `docs/02-systems/14-buildings-and-rooms.md` (`CancelBuilding`).

## Tests

- A UI test: a planned wall's build job selected in Jobs, `[x]`: the plan is gone (no `planned` building on the tile, no build job); a workshop recipe job's `[x]` still cancels just the job.

## Decision

- Option 1. `[x]` on a build job, or on a batch of them, sends `CancelBuilding` for each building still planned or being built, with no question asked, as the building panel's own `[x] cancel the plan` does. Any other job keeps `CancelJob`.
- Not touched: a `deconstruct` job's `[x]` has the same shape (14 makes it again while the building is marked to be taken apart), and no command takes that mark back.
