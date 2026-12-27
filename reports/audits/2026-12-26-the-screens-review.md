# The screens, played by chance

**Date:** 2026-12-26 · **Branch:** t-review-screens · **Base:** t-batch-next 8a254fb92 · **Spec:** [24](../../docs/02-systems/24-ui-and-input.md), [keymap and screens](../../docs/03-content/ui-keymap-and-screens.md), [panels](../../docs/04-implementation/ui-screens/panels.md), [fortress screen](../../docs/04-implementation/ui-screens/fortress-screen.md)

Some sixty branches this week each added a row, a key or a line to the interface. This review looked at what they add up to. A script pressed keys and clicked by chance on real halls, in ASCII and in graphics, and checked the screen after each step. Another pressed each key shown in one game, clicked on it in a twin, and compared the two. The saves of this week's play-tests were loaded on the present code. The panels were then read by eye.

## Summary

- **The game never threw**, in @STEPS@ steps on @SEEDS@ games.
- **Looking changes nothing.** The hall with a player at its screens and its twin without one had the same world hash at each of @COMPARED@ comparisons. @HASHNOTE@
- **@FAULTS@ kinds of fault were found and mended**, each with a test.
- **The worst were clicks and keys that did something else than they said**: a click on "[Esc] back" sent everything picked to the depot; a panel hidden with `Tab` went on taking keys.
- **Old saves load as they were.** @SAVES@
- Nothing wants a redesign, so no task was filed.

## Faults, in the order a player would mind them

| # | What the player met | Where | Mended |
|---|---|---|---|
| 1 | Picking goods for the depot, a click on "[Space] pick" or "[Esc] back" sent all that was picked and shut the panel: the whole line was one button. | `panels/stocks.ts` | Each is its own button. Only "[t] move" sends. |
| 2 | A panel hidden with `Tab` went on taking keys: `+` made a new squad where it should have sped the game up, and `Esc` did nothing to be seen. | `screens/fortress.ts` | A hidden panel is asleep. `Esc` closes it and goes on to the menu. |
| 3 | In lists that change while time runs (Units, Stocks, Orders, Jobs, Animals, Mood, the depot) the cursor kept its number and not its row. A row that came in above put it on somebody else, just before the key was pressed. | `widgets/list.ts` (`CursorHold`) | It stays on its row. |
| 4 | Advice was cut before its end: "dig down to rock: the soil here »", "0 mechanisms in stock: 1 will wa»", "Tried again later, or when a doo»", what a drying rack makes and from what. | `panels/orders.ts`, `build.ts`, `building.ts`, `depot.ts` | It is wrapped, and the list above gives up the rows. |
| 5 | Texts named the letter of another panel where the open one uses that letter itself: "Labors [l]" in Jobs, where `l` turns the labor filter. | `widgets/label.ts` (`elsewhere`) | They say "[Esc] [l]" there. |
| 6 | In Build's list "[x] any" and "[r] rotate" were shown, but `x` did nothing and `r` opened Our raids until a building was picked. | `screens/fortress.ts`, `panels/build.ts` | Both act on the line shown, by key and by click. |
| 7 | With the list of who joins a squad open, the alert keys `1` `2` `3`, `+` and `x` above it did nothing, though a click worked. | `panels/military.ts` | They work. |
| 8 | The Blast tool showed "Charge [<] … [>]" and "Kegs [-] 1 [+]", but `<` `>` change the level and `-` `+` the priority. | `panels/designate.ts` | They are drawn as arrows to click, `◄ 1 ►`, without key caps. |
| 9 | "[Del] clear" by key took the clearing box. By click it said to select a rectangle first. | `screens/fortress.ts` | The click does what the key does. |
| 10 | While a zone was being resized its settings stood in the panel but their keys were dead. | `panels/zones.ts` | They work. |
| 11 | `Esc` seemed to do nothing when a selection was left on a level no longer on the screen. | `screens/fortress.ts` | That selection is no step of its own. |
| 12 | A new hall opened with the panel left open in the last one. | `app/game.ts` | It opens on its map. |
| 13 | With many saves, Load ran past the bottom of the screen and the chosen save could not be seen. A long name ran past the right edge. | `screens/load.ts` | The list scrolls with the cursor. A long name is cut. |
| 14 | On the far map, names of places close together were written over each other. | `render/far-map.ts` | They slide, or the name is left out. The list beside it names each place. |
| 15 | On the trade screen the prices stood to the left of their heading and not under each other. | `screens/trade_session.ts` | They are right-aligned under it. |
| 16 | Look showed "[Tab] link" with no link in view, where `Tab` hides the panel. Civilizations showed "[←→] pick" while the arrows chose a material. | `panels/look.ts`, `civilizations.ts` | Neither is shown then. |
| 17 | Raw names: "nest_box" and "cut_gem" in the trees of goods, "bar (165)" for tin, what a patient needs in the hospital. | `messages.ts`, `widgets/tree.ts` | They are words. |
| 18 | In graphics the caps of the keys in a chosen row lay under its brass and could not be read. | `graphical/widgets.ts` | They are drawn over it. |
| 19 | Names were cut with room beside them (wild animals), and so were the name of who is unconscious, the age of a job open for a year, a vault's state and what a caravan brought. | `panels/animals.ts`, `units.ts`, `jobs.ts`, `threats.ts`, `civilizations.ts` | They have the room, or wrap. |
| 20 | A path such as "[Esc] > Settings" was broken over two rows, so that its key was no key to click. Build's last help line fell off the panel when a magma workshop was chosen. A three-figure order count cut the help beside it. | `widgets/label.ts`, `panels/build.ts`, `panels/orders.ts` | Whole. |

## How the script played

- **Where:** four played halls, and new games from the title screen over 25 to 50 days: title, world, embark, all panels and tools, trade, far map and send screen, the tale viewer, saves, menus and Help; running, paused, in an alert, a siege, a dialog and a film; both displays at 1920 x 1080.
- **What it checked after each step:** no exception; the screen draws, and the same twice; nothing past a panel's edge; no "undefined", "NaN", "[object" or raw key; a key shown does something and a key that does something is shown; one key for one thing; `Esc` leads back to the map; a list's cursor stays on its row; text typed is no hotkey; and the hash.
- **Rounds on Actions:** 52021557014, 52030744518 and @RUN3@ (on the mended code). The numbers above are of all three.
- A little of it, 220 steps a display, runs in the unit suite (`t-review-screens-played.test.ts`, 21 s). The long form is `test/perf/t_review_screens_probe.test.ts` through `measure.yml`.
- **Judged and left:** the check boxes on the world map and a rack (`[x]`) and the values in Settings (`[on]`) look like keys and are none; they are the look of those boxes, and in graphics they are switches. Long names in narrow columns are cut with `»` and stand whole in the tooltip. The strip's lines are cut, and whole in the Log.

## Old saves

@OLDSAVES@

## Not checked

- Films and sound were only seen to start and stop.
- Windows smaller than 1920 x 1080, by the owner's rule.
- The browser itself: the script plays the game without one. The e2e run of CI does that.
