# T-1542 — A strongroom does not draw the artifacts to it

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, finding 1) · **Severity:** major — the room made to keep the hall's best piece safe stays empty while the piece lies in the open yard · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Stockpile #8, in a stone chamber behind a door, was set to "Artifacts: only (strongroom)". Flintbrow was then taken off its bearer. It was carried into a bin of Stockpile #1, the everything pile **outdoors**, which stood nearer. I set #1 to "none"; it was carried to Stockpile #5 instead. It never came to the strongroom. To make one strongroom work the player must set every other stockpile that takes armor or weapons to "none", and nothing says so.

The rule is as written: `any` is the default, so every ordinary stockpile takes artifacts by its filter, and the nearest wins (13 § Stockpiles, The strongroom).

## What to do

Proposal: while a stockpile set to `only` accepts an artifact, has room for it and can be reached, a stockpile set to `any` neither takes it nor keeps it. The haul goes to the strongroom, and one already lying in an `any` stockpile is moved, as after a changed filter. With no such room the rule is today's. A player who wants a piece elsewhere has `none` and `only` as before, and links are untouched.

The other way, weaker: only a word on the strongroom's panel, "3 other stockpiles take artifacts too".

## Spec

13 § Stockpiles, The strongroom; `ui-screens/panels.md` § Stockpiles.

## Tests

An outdoor `any` pile beside the piece and an `only` pile far off: it goes to the far one. The strongroom full, forbidden or out of reach: it goes to the near one. A piece lying in the `any` pile when the strongroom is made: it is moved.
