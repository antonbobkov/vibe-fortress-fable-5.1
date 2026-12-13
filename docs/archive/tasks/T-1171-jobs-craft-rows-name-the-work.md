# T-1171 — Jobs: craft rows read just "Craft", and Add order's "Buckler · forge · no forge"

**Closed:** 2026-12-13, in 838f6da3.

**Source:** [UI sweep](../../../reports/audits/2026-12-13-ui-sweep.md) § 3 · **Size:** S · **Needs:** — · **Status:** open

## Why

**Jobs.** On the played fixture, four of the Jobs panel's rows read `5  Craft  open 1 day`, and nothing else (`out/t-ui-sweep-shots/f13-jobs__1920x1080-s1.png`, the same at every size and window). A craft job's text is "Craft" plus its workshop's name (`jobText` in `panels/jobs.ts`), and `fitCell` falls back to the bare kind when that does not fit the fixed 16-column Job column. "Craft still" and "Craft kitchen" fit. "Craft carpenter's workshop", "Craft craftsdwarf's workshop" and "Craft mechanic's workshop" do not, so all of them become "Craft". A row that only says "Craft" does not tell the player which job it is. The Job column stays 16 wide even when the sidebar has room.

**Add order.** A recipe that more than one workshop makes names its workshop in its card, and a locked one adds its reason, so a row reads `Buckler · forge · no forge` (`f15-add-order__1920x1080-s1.txt`). That says "forge" twice.

## What to do

- Jobs: name a craft job by what it makes, as the Orders panel does ("Craft bed", "Brew drink", "Stone crafts"), cut with `»` before it drops to the bare kind. Also let the Job column take a share of a wider sidebar rather than a fixed 16 columns.
- Add order: when a recipe's lock is the missing workshop that its card already names, say that workshop once: `Buckler · no forge`, or `Buckler (forge) · not built`.

`jobs.md` / `panels.md` § Jobs and § Add order, with the wording settled there first.

## Tests

Unit: on the played fixture, no Jobs row's job text is a bare job kind when the job has a recipe. Add order's row for a locked recipe names its workshop once.

## Progress

Done on `t-ui-small2`. A job made by a recipe is named by the recipe, as Orders names it ("Bed", "Brew drink", "Stone crafts"); its whole text adds the workshop ("Bed at carpenter's workshop", the cell's tooltip and what the filter matches). A batch of one recipe reads "Bed ×3". Add order's twin with no workshop reads "Buckler · no forge" (or "· forge not built yet"); a built twin still says "Buckler · carpenter's workshop".

Not done: the Job column taking a share of a wider sidebar. The sidebar is always `SIDEBAR_COLS` (36) wide, the large-text grid only narrows it, so there is no wider sidebar for the column to grow into; it stays 16.
