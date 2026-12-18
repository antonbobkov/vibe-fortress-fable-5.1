# T-1345 — The Animals panel's `[p]` cycles pastures; a list and a "move all here" would be quicker

**Closed:** 2026-12-17, in a838dfb38.

**Source:** play-test 24 (`reports/audits/2026-12-17-playtest-24.md`), left from T-1340 · **Size:** S · **Needs:** — · **Status:** open

## Why

`[p]` in the Animals panel moves the selected row to the next pasture, then the next, then off pasture. With four pastures a player presses it up to four times per row and reads the status row each time. Moving a whole herd to a winter pasture means doing that for every row.

## What to do

- `[p]` opens a list of Off pasture and every pasture with what it will feed with the row on it ("Feeds 3 of 5 grazers"), as the Look view's picker does (24 § Inspection); `↑` `↓` `Enter` choose.
- `[m]` on a pasture's zone panel: "Move all grazers here", with the line it would read ("Pasture #2 feeds 4 of 9 grazers") and a confirmation when it is too small.

## Spec

- `docs/02-systems/08-animals-and-domestication.md` § Player-facing behavior.
- `docs/04-implementation/ui-screens/panels.md` § Animals, § Zones.

## Tests

- A UI test: `[p]` opens the list; `Enter` on Pasture #2 moves the row there.
- A UI test: `[m]` on a pasture moves every tame grazer to it.
