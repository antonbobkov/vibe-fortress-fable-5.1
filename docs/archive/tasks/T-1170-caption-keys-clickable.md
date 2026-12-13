# T-1170 — The key captions under many panels are plain text: a click on them does nothing

**Closed:** 2026-12-13, in 2a1d0a8d.

**Source:** [UI sweep](../../../reports/audits/2026-12-13-ui-sweep.md) § 3 · **Size:** M · **Needs:** — · **Status:** open

## Why

`panels.md` says every action row is clickable, and 24 § Keyboard parity says every key that opens a panel or moves the camera has a click. The sweep clicked every key cap in every panel and looked for ones with no click region under them. In graphics mode a key cap is a raised brass button, so a dead one is more misleading than a dead `[k]` in glyph mode.

The UI sweep fixed the Units panel's Dwarves tab (`[Enter] inspect [l] labors`, `[c] center [i] idle`) with `captionButtons`, the way Workshop, Military's alert row and Orders' `[n]` already do. These captions are still drawn with `label` and take no click:

| Panel | Key caps with no click region under them | Where |
|---|---|---|
| Jobs | `[Enter] center`, `[x] cancel`, `[p] sooner`, `[S-p] later`, `[o] standing orders`, and `[l]` in the labor priorities line | `panels/jobs.ts` 463–470 (the keys are handled in `screens/fortress.ts`, so `drawJobsPanel` needs callbacks) |
| Log | tabs `[1] All`, `[2] Alerts`, `[3] Combat` | `panels/log.ts` ~176 |
| Animals | tabs `[1] Tame`, `[2] Wild`; `[p] pasture`, `[S-s] slaughter`, `[a] assign`, `[n] name`; Wild: `[h] hunt toggle` | `panels/animals.ts` |
| Civilizations | `[←→] pick`, `[p] prio`, `[x] remove` | `panels/civilizations.ts` |
| Mood | `[Enter] holders`, `[s] sort tier` | `panels/mood.ts` |
| Military | `[o]` in "No weapon in stock: order one [o]" | `panels/military.ts` |
| Orders | `[+/-]` beside the count | `panels/orders.ts` |
| Material list (Orders, Workshop `[f]`) | footer `[Enter] choose`, `[Esc] back` | `panels/orders.ts` |
| Labors | `[a] all on/off` | `panels/labors.ts` |
| Look on a tile | `[1]`–`[9] open` | `panels/look.ts` |
| Designate | `[<] [>]` in "Click 2 corners; [<] [>] levels." | `panels/designate.ts` |
| Status row | `[Esc] cancel` while a designate or zone tool is armed; `[r]`, `[x]`, `[Esc]` while placing a building | `screens/fortress.ts` `drawStatus` |

The probe found the same keys at every Interface size and window (`out/t-ui-sweep-shots/probe-fortress-*.json`, `deadCaps`). Keys drawn greyed because they do nothing right now (Add order's `[-]` at quantity 1, Build's `[r] rotate` for a building that does not turn, the fixture's `[S-a] Abandon`) are left out.

Help's Start page, the Keys page's global rows, and the `[z]`/`[s]` in Look's and Mood's "Helps:" lines name keys as documentation, so they are left as they are (24 says only panel key rows are buttons).

## What to do

In each panel, swap `label` for `captionButtons` (or `actionRow`), with one callback per `[k] words` piece that does what the key does. Where the key is handled in `FortressScreen.handleKey`, pass the callback through `PanelContext` or call `panel.key(ctx, …)`, as Units now does. A piece whose key does nothing right now (nothing selected) gets `null`, so it is drawn as text with no click.

Behaviour only: no change to how anything looks.

## Tests

One unit test per panel, in graphics and glyph mode, as in `test/unit/ui/graphical/t-ui-sweep.test.ts` (Units): click the middle of each caption piece and check it does what its key does. A sweep test can also walk every panel and check that every `keycap` mark in the sidebar lies over a hit region.

## Progress

Done on branch `t-ui-keys`: every caption in the table takes its click. Panels pass `ownKeyRun(ctx, key)` (the new `PanelContext.ownKey`, which presses the open panel's own key as written) to `captionButtons`; a two-key piece (`[←→]`, `[↑↓]`, `[+/-]`) takes a pair of runs, split at the key's middle. Status row 2's keys are hit regions that press the key as shown (`FortressScreen.hitRowKeys`). Jobs' `[l]` opens the labor manager and Military's stock-line `[o]` opens Orders (the key `o` in Military turns the squad off: filed as T-NEW military-stock-line-key). Tests: `test/unit/ui/graphical/t1170-caption-keys.test.ts`.
