# T-1472 — The e2e `full-year` failed once at its trade: "one offer was completed", 0 in 15 s

**Closed:** 2026-12-23, in cc5b60281.

**Source:** ci.yml run 51284617898 on dc9379b2c, attempt 1 (the e2e job; green on the job's re-run) · **Severity:** minor (a flaky gate, the game is not at fault) · **Size:** S · **Status:** done on branch `t-e2e-flake-1222`

## Why

The failed attempt's log stops hearing the game's events at the day-30 quick load: its last line from the year's event listener is the deer that bled out on day 30, before the quick save. A passing run of the same world prints a deer killed on day 37, a brew on day 39, two meals on day 41, then `CaravanArrived` and `CaravanAtDepot` on day 45. The failed run prints none of these, yet the caravan reached the depot (the reader-based wait passed), the goods were hauled and the broker opened the session. Only the count in the tracker, `tradesDone`, which the listener keeps, stayed at 0.

The cause is a race in the test, not a timing limit and not the game:

- `F9` then `y`: the confirmation's answer pops the dialog at once and starts `loadSave`, which reads the save from IndexedDB and builds the new world asynchronously (`Game.loadSave`, `track`).
- The test waited for `screen() === 'fortress'` (true as soon as the dialog popped), compared the hash with the one before the save (true on the old world too, since it was paused at the saved tick), and called `__attachEvents()`, which put the listener on `h.host.world`. When the load had not finished by then, that was the old world.
- The load then replaced the world. The test stepped the new world through the hook, the readers followed it, but no event reached the tracker, so the trade completed and was not counted.

Reproduced on GitHub (probe branch `t-e2e-flake-1222-probe`, not for master), with the host's `load` held back 3 s in the page:

- run 51290046592: the old spec with the held-back load failed exactly as in CI (`one offer was completed`, received 0, at `tradeThroughUi`, no caravan lines after day 30); the same with a `settled()` wait passed. Twelve plain repeats of the old spec all passed, so the race is lost rarely on a runner.
- run 51291511070: the fixed spec (below), 12 plain repeats in four jobs, all green, and green with the held-back load (13 green). With the held-back load and the wait taken out it fails at the first check after the load, not at the trade: there the test had stepped the old world on to tick 41300 before the load put it back to 36000, so the clock check (`the clock is paused at tick 41300`) caught it. In CI the load landed between the listener's attach and the first step, the case the new guard catches.

## Decision

Fix the test; do not raise any timeout (the 15 s was never the limit: the count could not move at all).

- After `y`, `full-year` awaits the hook's `settled()` (which covers the save and the load the app started) before it compares the hash and attaches its listener. The hash check now compares the loaded world, not the old one.
- `attach` records the world it listens to; `playTo` fails with "the year's event listener is on the world being played" if the world played is another one, so a listener left behind fails at the first step, named, instead of as a missing trade.
- The rule is in `docs/process/testing-strategy.md` § E2E harness: a test that reads, steps or listens to a loaded world awaits `settled()` first.

`quick-save-load` and `graphics-quick-save-load` already poll the hash until it changes back to the saved one, which waits for the load; `full-year` could not, because its save and load are on the same tick. The game is unchanged.
