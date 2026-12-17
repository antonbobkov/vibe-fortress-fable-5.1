# T-1265 — Stocks reopens on the last row, so `f` forbids the wrong thing

**Closed:** 2026-12-16, in 4208a036f.

**Source:** play-test 19 (`reports/audits/2026-12-16-playtest-19.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

The spec says "The stocks panel opens on its first row, the food." (24 § Rot is shown where the food is). In play it reopens on the row it was closed on. At Silverstair I forbade drink, closed Stocks, reopened it later to undo that and pressed `f` again: the cursor was on seeds, not drink, so I forbade all the seeds. Seeds stayed forbidden until I noticed.

Checked again on Day 27 of Autumn, Year 4: I opened Stocks (the cursor on food), moved down three rows, closed it with Esc and opened it again. It reopened on the fourth row, not on food (`reports/audits/2026-12-16-playtest-19/stocks-reopen.webp`).

Stocks has one-key actions that act at once (`f` forbid, `Shift+D` dump, `Shift+M` melt, `t` to depot). A panel that reopens somewhere the player doesn't expect makes these easy to misfire. A forbid on a whole category is silent and hard to spot afterwards.

## What to do

- Make Stocks open on its first row, the food, as the spec says. Or, if keeping the row is the better design, change the spec and make sure the cursor's row is in view and plainly marked when the panel opens.
- Either way, a forbid of a whole category could note itself in the log line under the tree ("Seeds forbidden: 412 units"), so the player sees what `f` did.

## Spec

- None if the code follows 24's line. If the row is kept, change `docs/02-systems/24-ui-and-input.md` (the line above) and `docs/04-implementation/ui-screens/panels.md` § Stocks.

## Tests

- Unit: open Stocks, move down, close, reopen: the cursor is on the first row.
