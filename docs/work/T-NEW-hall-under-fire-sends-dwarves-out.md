# T-NEW — A hall under fire sends its dwarves out through the lock-on-alert cavern door, which then locks them out

**Source:** play-test 32 (`reports/audits/2026-12-23-playtest-32.md`, Noted, not filed: eight civilians on one tile beyond the cavern door) · **Severity:** major — the whole hall stands shut out of the fortress, on one tile, for a four-day alert · **Size:** S · **Needs:** nothing · **Status:** done on `t-fix-shelter`

## Why

Reproduced headless from `ashvale-au5-base` with the play-test's own orders (two stockpiles in the hall, the squad's station moved from the stair to the hall, a dig) and the Hearth alert on the tick the ambush sprang (72481); the deaths and the raid's end fall on the same ticks as in play.

- At 72721 a gloam archer is down the stair, and its line of fire covers 76 of the hall's 77 tiles. No tile of the hall is a shelter (19 § Hearth alert retreat, step 1), so step 2 looks for the nearest indoor tile out of the fire "behind a door". The only door in reach is Door #2 to the cavern, so every dwarf is given (50,63,23), its cavern side.
- They walk out, and stand outside a `lock_on_alert` door, which holds it open to the end of the grace. At 72890 it locks. The hall and its food are out of their reach, their kept tile stays (50,63,23), and they wait there until the alert is calm, four days later; the archer was dead by 73413.

The rules did not mean it: "behind a door" is there to put a door between the dwarf and the raiders, and the alert's own doors are the fortress's edge.

## Decision

- A shelter is never farther out from the hearth than the dwarf, counted in the alert's doors (T-1473's search gives each tile's count: `buildings.alertLayers()`).
- When the hall is reached but has no tile for the dwarf, the nearest tile out of the fire shelters it with no door between, one that no other dwarf shelters at first. Without it the first rule would leave the dwarves in the hall under fire.
- With the fix, the same replay gives every civilian inside the doors a tile of its own in the workshops south of the hall, and they are back in the hall later in the alert, inside the locks throughout; the same two dwarves die on the same ticks.
- Not touched: with no hearth, two indoor sides of an alert door cannot be told apart, and step 2 is as it was.

## Spec

19 § Hearth alert retreat (step 2), 14 § Interfaces (`alertLayers`).

## Tests

`test/unit/defense/t-new-shelter-inside-alert-door.test.ts`.
