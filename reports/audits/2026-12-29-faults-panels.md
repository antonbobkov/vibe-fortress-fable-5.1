# A hunt for faults in the panels, with keys and with the mouse

**Date:** 2026-12-29 · **Branch:** t-hunt-panels · **Base:** t-batch-next a3dd0b934 · **Read:** what [the last hunt](2026-12-29-faults-last.md) named as not reached: the panels for jobs, sorties, the depot and trading, gear, stocks, pastures, stockpiles, labors and standing orders; the embark with its testing page and loadouts; the hints, the tutorial and the quiet weeks' lines. In graphics mode, 1920 × 1080, with the mouse as well as with keys.

## What was found and mended

Each has a test that fails without the mend. **Brought in** is by `git blame`: "older" is before 12-21, "the week" is 12-21 to 12-28.

### Lists left open while time runs

| # | What a player saw | How bad | Brought in |
|---|---|---|---|
| 1 | In the labors panel and the labor manager, somebody above the cursor died or came: `[a]` and `Enter` set the labors of the neighbour | medium | older (2026-09-18, 10-05) |
| 2 | The list of materials for an order stayed open when the order was done, and the choice went to the next order | medium | the week (12-26) |
| 3 | The choice of a pasture: another pasture taken away moved the cursor to the neighbour; an animal that had died or been sold was still counted and sent | medium | older (2026-11-24) |
| 4 | "Orders waiting" in Jobs: `Enter` opened another order; after a workshop's own list had been shown, it held that workshop's orders only | small | older (2026-10-14) |
| 5 | The artifacts tab: the cursor stood on another artifact when one was taken up | small | the week (12-23) |
| 6 | Sorties: the one chosen among the held came home, and `[p]` and the place shown still went by him | small | the week (12-25) |

### Trading and stocks

| # | What a player saw | How bad | Brought in |
|---|---|---|---|
| 7 | A kind of good forbidden in Stocks while a caravan stood in the hall: the merchants' goods of that kind could not be bought, and every offer with one was refused with "those goods are not at the depot" | **medium to high**: nothing says why | older (2026-09-18) |
| 8 | A forbidden good of ours at the depot was listed for sale and spoiled the whole offer in the same way; it could not be taken back from the depot either | medium | older (2026-09-27) |
| 9 | A good marked for the trade and used up meanwhile spoiled the whole offer | medium | older (2026-09-28) |
| 10 | Goods picked for the depot, one of them eaten, worn or forbidden meanwhile: nothing went, and the status line said that all did | medium | older (2026-09-28) |
| 11 | A rectangle on the map with one forbidden stone in it: `[t]` sent nothing at all to the depot | medium | older (2026-10-04) |
| 12 | A click on a good's `[+]`, then on `[a] all`: all of another good went into the offer | medium | older (2026-10-23) |
| 13 | `[f]` on a whole category of which some was forbidden forbade the one part and freed the other; the count left out what a filter hid | medium | older (2026-09-24, 12-16) |
| 14 | A request for deepsilver, made while the mountain folk sold it, and their regard had fallen since: no request to them could be added, changed or taken off without taking that one off first | small | older (2026-11-14) |

### Sorties

| # | What a player saw | How bad | Brought in |
|---|---|---|---|
| 15 | `[o]` under a ransom's price ordered the wrong thing: for bars of copper, iron, silver or gold an alloy of a material that it cannot take; for ale a brew that can never run; for cheese another cheese | **medium to high**: the captive waits for goods that never come | the week (12-25) |
| 16 | "Nothing is left there." stood directly over "Ours, and wanted back: an iron mail shirt." | words | the week (12-25) |

### Saves, the embark, the rest

| # | What a player saw | How bad | Brought in |
|---|---|---|---|
| 17 | Two halls in the same season of the same year: the younger's autosave took the older's place | medium: up to a season of play lost, if there was no other save | older (2026-09-17) |
| 18 | Embark: a dwarf's name being typed was lost with a click elsewhere | small | older (2026-09-18) |
| 19 | Embark: "Replace your changes?" took keys only; a click went through to what lay beneath | small | older (2026-09-18) |
| 20 | The testing page: a find typed for one field still held for the next, so that its arrows went nowhere | small | older (2026-11-09) |
| 21 | An animal marked for slaughter by mistake, the mark taken off: its pasture was gone, and it was left with none unless the player saw it | small | older (2026-09-23) |
| 22 | The quiet weeks' lines: two who quarrel "worked beside each other today" when it was days ago; "has met no foe yet" of one who has slain, and has been renamed since | words | the week (12-27) |

**On the autosaves (17).** It could cost play, so it is mended: a hall that finds another's autosave in its place writes `auto-<year>-<season>-2`, and so on. Four autosaves are kept, as before, whichever halls they are of. Saves of older builds load as before. One case is left: two halls of the same seed *and* the same name cannot be told apart, and share the place still.

Tests: [lists and trading](../../test/unit/ui/t-hunt-panels-lists.test.ts) (1 to 5, 9 to 14, 21), [the held](../../test/unit/sorties/two-held.test.ts) (6), [forbidden goods](../../test/unit/trade/t-hunt-panels-forbidden.test.ts) (7, 8), [the price](../../test/unit/sorties/t-hunt-panels-price.test.ts) (15), [the emptied place](../../test/unit/sorties/named-first.test.ts) (16), [autosaves](../../test/unit/save-game.test.ts) (17), [the embark](../../test/unit/ui/t-hunt-panels-embark.test.ts) (18 to 20), [the quiet days](../../test/unit/ui/t1826-quiet-days.test.ts) (22).

## Found and filed

- [T-1874-a-filter-and-an-order](../../docs/work/T-1874-a-filter-and-an-order.md): `[f]` in Stocks with a filter typed goes to what the filter hides as well; `[t]` on the same row does not. For the owner to say.

## What changes a whole hall

Nothing, unless the player gives the order: 7 and 8 change what an order to forbid, dump or melt a kind does while a caravan is here, and let forbidden goods be taken back from the depot; 14 lets a request through that was refused. The others are of the screens. No golden and no world hash changed, and nothing was measured over years.

## How it was looked for

- Reading, each rule in `docs/` beside its code.
- A browser driven as a player would, in graphics mode with the mouse and with keys: goods picked under a filter, hauled, and traded to a signed offer; labors by click; scouts sent, and a raid of squads with its medic and its question, the order sent held against the screen; the stockpile editor; animals; a new world to its embark and the testing page. The saves were those of the play-tests.
- Clicks and keys at random while time ran, in eleven runs on three halls and one on the testing page: some 4,500 of them. No error, no broken text.
- The whole of the tests ran once on the finished code, on GitHub, and passed: 10,201 unit tests and 70 played in a browser.

## Read and found sound

- **Trading:** the totals and what the merchants say of an offer; the depot panel and its offers; the requests editor; what trading does with goods reserved, carried or worn: none of them is offered, and a good reserved meanwhile refuses the offer.
- **Sorties:** the send screen and its order; the muster; the tales; the far map; the wants.
- **Orders:** the cursor, the standing orders, workers and apprentices.
- **Stockpiles:** the editor, the filter tree, presets.
- **People and gear:** the lists of a squad's members, gear, the owner of a room.
- **Beginning:** the embark's lists, loadouts, the population cap, the hints, the tutorial.

## Suspected and dropped

From the five other reports: the embark's question (19), the name dropped by a click (18), the place of an autosave (17), the artifacts tab (5) and the slaughter mark (21) were true, and are mended. The Send screen's `[+]` with four animals chosen says why it does nothing.

## Seen, and not proven

- The zones panel's menu keeps the number of a row; nothing in it was seen to move.
- Two presses of `[+]` on one thing within a tick: the second is reckoned from what stood before the first.
- `[1]` to `[3]` in the depot panel are ranked anew as the stock changes, so that a second press may send another kind. The status line says what went.
- "Wear metal … heard three times as far" is said of a sneaking party to a place where nobody is.
- A tale of a fight, stepped with `.`, may go a step past its end.
- The Legends list past some 72 halls, and the dwarf without arms who feeds himself, stand as the last hunt left them.

## Not reached

- Jobs whose way is cut: another agent has them.
- Two caravans at once, and a depot taken down while its caravan trades, were read and not played.
- The muster was read, and seen once.
