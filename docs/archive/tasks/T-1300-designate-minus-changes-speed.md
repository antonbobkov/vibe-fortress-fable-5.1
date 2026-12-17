# T-1300 — '−' in the Designate tool lowers the game speed, not the priority

**Closed:** 2026-12-16, in 740230814.

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, noted) · **Size:** S · **Needs:** — · **Status:** done in the commit that adds this file

## Why

The Designate tool shows `Priority [-] 5 [+]`, but pressing `-` lowered the game speed to 1×: only the digits set the priority, and `+` `-` fell through to the global speed keys.

## What was done

While the designation tool is open, `+` (or `=`) and `-` step its priority up and down, as the two brackets of its row do, before they are the game-speed keys (`docs/03-content/ui-keymap-and-screens.md` § Designate panel). Test: `test/unit/ui/t1295-t1299-pt20-fixes.test.ts`, "T-NEW designate minus steps priority".
