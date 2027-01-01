# T-1937 — Train every dog of a row at once

**Closed:** 2027-01-01.

**Source:** [play-test 74](../../../reports/audits/2027-01-01-playtest-74.md) · **Kind:** idea, small · **Severity:** low · **Size:** S · **Status:** done

## What happened

"dog ×12" is one row in Animals. `[t]`, War, Enter trains one of them. To make twelve war dogs takes twelve times three keys, and the row moves each time. `[p]` on the same row moves all twelve to a pasture. Since this play-test the status row at least says "1 of 12 dogs will be trained for war."

## Proposal

With more than one animal in the row the training choice has a third line, "all 12: [S-Enter]". It gives one command for each animal; they are trained one after another, as the trainers have time.

## Done when

`Shift+Enter` on a row of three sends three commands and the status row says "3 dogs will be trained for war."; Enter does what it does today.

## What was done (1 January 2027)

The training choice of a row of several animals ends with `[Shift+Enter] train all 9`, a key and a click; the status row says "9 dogs will be trained for war." Enter trains one, as before. Seen in the browser at 1920 × 1080. Tests: `test/unit/ui/t246-train-animals-rename.test.ts`.
