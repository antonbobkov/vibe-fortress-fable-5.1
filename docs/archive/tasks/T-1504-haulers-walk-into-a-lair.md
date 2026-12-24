# T-1504 — Dwarf after dwarf walks into a monster's lair to haul what lies there

**Closed:** 2026-12-23.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 2) · **Severity:** major — it took a fortress of 6 dwarves down to 3 in less than a day · **Size:** M · **Needs:** nothing · **Status:** open

## Why

Amberhollow (`test-1` region 1558), Spring 8 to 13 of Year 1. Egil had died in the opened barrow, and his gear lay by its waking keeper around (35,79,27). A Weapons and armor stockpile at home wanted it, so two haul jobs stood open. Each dwarf in turn took one, walked to the barrow, met the keeper and fled or was cut down, and the job went back to `open` for the next: its `threatHits` was 7 within a day. The keeper killed Snorri on Day 10 (tick 11597), Torvald that night (11957) and Jorunn the next dawn (12312), each within a tile or two of the gear, and the hall read "4 dead wait for burial". Nothing on screen says why they keep going there. The cure is to find the items in Stocks and forbid them.

The guards against this look at the wrong tile. `avoidsThreat` and `threatHolds` (`src/systems/jobs/board.ts`, about lines 1618 to 1690) test the job's anchor and stand tiles. For a haul those are the stockpile slot, safe at home; the tile the item lies on, where the dwarf goes first, is not looked at. So a civilian that remembers the keeper still takes the job, and the job is never blocked `threatened`. The code makes no difference between hostiles, so any that stays by loose goods should do the same (a cavern monster, a tomb's guardian); only the keeper was seen.

## What to do

Count the tile of an input still to be fetched as a tile the job is worked from: `avoidsThreat` skips a job with an unfetched input in reach of the threat the worker remembers, and `threatInterrupt` blocks the job `threatened` when the hostile stands by that input. Bodies are the same case (`bury` fetches a corpse). The bearer's truce must still work: a haul that carries a grave's good back has its anchor in the lair on purpose.

Then consider a line for the player: "Egil Hearthbeard's gear lies by the barrow wight, and nobody will go for it."

## Spec

- `docs/02-systems/11-jobs-and-labor.md` § Assignment step 1 ("a job whose anchor, or every one of whose stand tiles, lies on the hostile's last seen level within `THREAT_RADIUS`"), the interruptions paragraph and § Blocked jobs (`threatened`). The code does what these lines say; the lines leave out the tile a haul begins at, so this is a change to the spec as well.

## Tests

- An axe beside a hostile that stays put, a stockpile far off: the dwarf that fled does not take the haul again while it remembers; after the interruption the job is blocked `threatened`, and it opens when the hostile dies.
- The same for a `bury` job whose corpse lies by the hostile.
- A grave's good hauled into its own barrow by day is still carried (18, the bearer's truce).

## Decision

- An input the job names (a haul's item, a burial's or a butcher's body, a good for the depot) counts where it lies. A worker that remembers a hostile there skips the job, and one flight blocks it `threatened`.
- A dead dwarf's gear is one haul for each piece, so one flight for each would still have sent the whole fortress: a job for a thing beside a hostile that already holds another job `threatened` is blocked when it would be claimed.
- A job that takes any item of a kind (a log for the carpenter) is not blocked for one that lies by a hostile. It lets that one go and takes another; only when there is no other does it wait `threatened`.
- A barrow's keeper comes at nothing beyond its reach (`mayMind`), so by day its reach of 2 holds the goods and by night 12. The end of a bearer's haul does not count by day, neither for one who remembers the keeper nor for the block.
- The player's line is the blocked job's: "Threatened: a barrow wight at (35,79,z27). Nobody goes to fetch from there until it is gone." No announcement.
- Not done: a rescue (`carry_patient`) of a dwarf lying beside a hostile, which has no input, and the line of fire over a haul's item (19), which looks at the stand and the delivery tile only.
