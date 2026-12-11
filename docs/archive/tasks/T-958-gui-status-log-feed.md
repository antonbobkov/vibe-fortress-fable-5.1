# T-958 — Graphics: the status bar, the log cards and the feed over the map

**Closed:** 2026-12-08, in ea48b313.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-957 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The status bar and the log are on screen all the time; the mock's top bar and notification cards are their graphical form ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- The status bar's row 1 fields as icons (`icon:status/…`), the hostiles' red pill, the speed buttons; the hover line's picture of what it describes.
- The log strip's lines as cards with an icon and tone per kind; the feed of `GUI_FEED_SECONDS` and `GUI_FEED_CARDS` over the map view's top left, clickable to centre (constants in `ui/constants.ts`).
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/status.ts`, the log strip's drawing (`drawLogStrip`), `src/ui/graphical/feed.ts` (new), the two constants in `src/ui/constants.ts`.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: each status field's icon and its tooltip's words; a card per log kind; the feed shows the newest alert for its seconds and a click centres. Golden `gui-fortress` (the fortress screen with the sidebar shut).

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions

- **Hooks in `ui/screens/fortress.ts`, outside the owned files.** The status bar, the strip's call and every click over the map are drawn and handled in `fortress.ts`, which no phase 4 task owns, so the task could not be done without it. The change there is kept to hook lines: `markStatusRow1` after row 1 is drawn, `markHoverPicture` after the hover line, a `hoverTile()` helper that `hoverLine()` now uses, the focus callback passed to `drawLogStrip`, `feed.draw` after the strip, and one line at the top of `pointerDown` that gives a press on a feed card to the feed. Nothing in them runs in glyph mode but the feed's watching of the log, which writes no cell. The three tooltip strings are added to `ui/strings.ts`.
- **Row 1.** Each glyph is an `icon` mark over its own cell: `icon:status/weather/<state>` (`night` for the moon), `population`, `spirit`, `patients`, `hostiles`, `caravan`; the date and `z` are words and stay so. The tooltips reuse the words the game has: the weather the Calendar's line (`ui.calendar.weather`) with "by day" or "by night", the population `ui.units.count.dwarf`, the hall spirit the Mood panel's `ui.mood.hall_spirit`; `+n` and `!n` keep the tooltips they have in both modes, and `$` gains "A caravan is on its way, at the depot or leaving". Icons draw their plinth and glyph until the painter draws atlas sprites (follow-up below).
- **The pill** is the `!n` cells drawn in the text colour on red (the painter draws a coloured background as itself): `danger` while a counted hostile stands in the view's columns on its level ("in view"), `danger` half-blended with black when none does; with the row's normal spacing it takes the blank cell at each side. "In view" is the glyph view's columns (`viewColumns`), which in graphics mode is the camera's saved box; there is no `MapView` in the fortress yet.
- **The speed field** is a `button` mark, `hot` while paused. One field, one button: the cell layout has no room for four, and a click and a right click on it do what they did.
- **The hover picture** goes in the hover line's first cell, a blank in the glyph layout: the first creature `tileContents` names (`creature:<species>`, the species' glyph and colour), else the terrain (`tile:<kind>/<finish>`, the compositor's glyph for that kind and finish, the material's colour); nothing for open air or an undiscovered tile. Writing the glyph there (graphics only) gives a picture today; the words do not move.
- **Strip cards.** Each line's rows are one `card` (a wrapped hint is one card of two rows), its kind's glyph written in the strip's first cell (blank in glyph mode) under an `icon` mark `icon:log/<kind>`. The kind is danger by severity, then mood or trade by the line's string key (morale's `announce.sulk`, `mood_tier`, `thought`, `miserable` families; trade's `announce.caravan`, `trade`, `oil_wagon`, `depot_goods`, `reputation`), then hint, alert, note. A card whose line has a focus is a hit that centres on it and marks it (`focusLine`); the pinned danger row's dismiss, registered after, still wins on its row.
- **The feed** (`NotificationFeed`) watches the log each frame in either mode, so switching to graphics shows only what came after. News is a line object not seen before, or one whose count grew; a folded standing alert (same object, `days` grown) is not. The first log watched and a replaced log (the last line seen is gone: a load, a new fortress) are taken as read; trimming at `LOG_MAX_LINES` keeps the last line, so it is not taken for a replacement. Cards stand at the map's top left, a cell in, half the map's width but at least `GUI_FEED_MIN_COLS` (32), up to `GUI_FEED_ROWS` (3) rows of words, one map row between cards. Two constants beyond the work file's two, because a layout number may not be inline; both in 24's table, *unmeasured*. A press on a card is taken before the map's handling, since the fortress never offers a click over the map to the surface's hit regions.
- **Base.** The first CI run on 8edd0bf7 failed `defence_year (M8)` ("building 0"), as that commit's own gate did: T-910's rule, reverted on master in ad3d199c. The branch merges ad3d199c; nothing of this task reaches the simulation.
- **Time** is the host's `now()` (the wall clock), as the strip's flash: a paused game's feed still empties after `GUI_FEED_SECONDS`.
- **Goldens.** `iso/gui-fortress` is new: the sidebar shut, a line of each kind, a spotted raider in view (the pill), the pointer on the map, the clock fixed by a mock of `Date.now`; the map's pixels are zeroed but for the feed's cards. `iso/gui-units` moves: its strip's hint is a card and row 1 has its icons and the speed button. Every file under `test/golden/render/` is byte-identical.
- **Not done:** the icons' sprites (the painter draws an icon mark as a plinth and its cell's glyph; T-994). The tutorial's box covers the feed's corner while the tutorial runs, and the alert banner (T-962) will share the map's top edge: left to those tasks and the parity audit (T-969).

## Spec

24 › Graphical interface › The status bar, the log and notifications: the icons and their keys, the tooltips, the pill, the speed button, the hover picture, the cards' kinds and clicks, the feed's news rule, size and clicks; `GUI_FEED_MIN_COLS` and `GUI_FEED_ROWS` in the constants table. graphical-mode.md's module map: what `feed.ts` holds.
